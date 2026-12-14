const assert = require("node:assert/strict");
const test = require("node:test");

const pool = require("../src/shared/browser/chromiumPool");

test("isRequestUrlAllowed blocks redirected loopback/metadata URLs and allows public https", async () => {
  assert.equal(await pool.isRequestUrlAllowed("http://127.0.0.1:3001/secret"), false);
  assert.equal(await pool.isRequestUrlAllowed("http://169.254.169.254/latest/meta-data/"), false);
  assert.equal(await pool.isRequestUrlAllowed("file:///etc/passwd"), false);
  assert.equal(await pool.isRequestUrlAllowed("data:image/png;base64,AAAA"), true);
  assert.equal(
    await pool.isRequestUrlAllowed("https://jabarprov.go.id/", {
      dnsLookup: async () => [{ address: "103.122.5.10" }],
    }),
    true
  );
});

test("enqueueOutageCapture deduplicates same appId and caps concurrency at MAX_CONCURRENCY (2)", async () => {
  pool._resetForTest();
  let running = 0;
  let peak = 0;
  const executed = [];

  const makeJob = (id) => async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 25));
    executed.push(id);
    running -= 1;
  };

  assert.equal(pool.enqueueOutageCapture(101, makeJob(101)), true);
  assert.equal(pool.enqueueOutageCapture(101, makeJob(101)), false); // deduplicated
  assert.equal(pool.enqueueOutageCapture(102, makeJob(102)), true);
  assert.equal(pool.enqueueOutageCapture(103, makeJob(103)), true);
  assert.equal(pool.enqueueOutageCapture(104, makeJob(104)), true);

  await new Promise((r) => setTimeout(r, 140));
  assert.equal(peak <= 2, true, `Peak concurrency ${peak} must be <= 2`);
  assert.deepEqual(executed.sort((a, b) => a - b), [101, 102, 103, 104]);
});

test("captureUrl blocks HTTP 302 redirect and multi-hop redirect to internal/metadata IPs via route.fetch", async () => {
  pool._resetForTest();
  const events = [];
  const fakePng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
  );

  let registeredRouteHandler = null;
  const fakePage = {
    route: async (_pattern, handler) => {
      registeredRouteHandler = handler;
    },
    goto: async () => {
      // Case 1: direct request to metadata IP
      await registeredRouteHandler({
        request: () => ({ url: () => "http://169.254.169.254/latest/meta-data/", method: () => "GET" }),
        abort: async (reason) => events.push(["direct-abort", reason]),
        continue: async () => events.push(["direct-continue"]),
        fetch: async () => {
          events.push(["direct-fetch-should-not-happen"]);
          throw new Error("should not fetch unsafe direct URL");
        },
        fulfill: async () => events.push(["direct-fulfill"]),
      });

      // Case 2: public URL returns 302 -> public hop 2 -> 302 -> 127.0.0.1 loopback (must abort before fetching loopback!)
      await registeredRouteHandler({
        request: () => ({ url: () => "https://hop1.jabarprov.go.id/", method: () => "GET" }),
        abort: async (reason) => events.push(["redirect-abort", reason]),
        continue: async () => events.push(["redirect-continue"]),
        fetch: async ({ url, maxRedirects }) => {
          events.push(["redirect-fetch", url, maxRedirects]);
          if (url === "https://hop1.jabarprov.go.id/") {
            return { status: () => 302, headers: () => ({ location: "https://hop2.jabarprov.go.id/step" }), dispose: async () => {} };
          }
          if (url === "https://hop2.jabarprov.go.id/step") {
            return { status: () => 302, headers: () => ({ location: "http://127.0.0.1:3001/secret" }), dispose: async () => {} };
          }
          throw new Error(`Unexpected fetch to ${url}`);
        },
        fulfill: async () => events.push(["redirect-fulfill-should-not-happen"]),
      });

      // Case 3: safe public redirect hop1 -> hop2 (200) fulfills cleanly
      await registeredRouteHandler({
        request: () => ({ url: () => "https://safe1.jabarprov.go.id/", method: () => "GET" }),
        abort: async (reason) => events.push(["safe-abort", reason]),
        continue: async () => events.push(["safe-continue"]),
        fetch: async ({ url }) => {
          if (url === "https://safe1.jabarprov.go.id/") {
            return { status: () => 302, headers: () => ({ location: "/final" }), dispose: async () => {} };
          }
          if (url === "https://safe1.jabarprov.go.id/final") {
            return { status: () => 200, headers: () => ({ "content-type": "text/html" }) };
          }
          throw new Error(`Unexpected fetch to ${url}`);
        },
        fulfill: async ({ response }) => events.push(["safe-fulfill", response.status()]),
      });
    },
    waitForTimeout: async () => {},
    screenshot: async () => fakePng,
  };
  const fakeBrowser = {
    isConnected: () => true,
    newContext: async () => ({ newPage: async () => fakePage, close: async () => {} }),
    close: async () => {},
  };

  const webp = await pool.captureUrl("https://jabarprov.go.id/", {
    launch: async () => fakeBrowser,
    assertSafe: async () => true,
    dnsLookup: async () => [{ address: "103.122.5.10" }],
    waitMs: 0,
  });

  assert.equal(Buffer.isBuffer(webp), true);
  assert.equal(webp.subarray(0, 4).toString("ascii"), "RIFF");
  assert.deepEqual(events, [
    ["direct-abort", "blockedbyclient"],
    ["redirect-fetch", "https://hop1.jabarprov.go.id/", 0],
    ["redirect-fetch", "https://hop2.jabarprov.go.id/step", 0],
    ["redirect-abort", "blockedbyclient"],
    ["safe-fulfill", 200],
  ]);
  await pool.closeBrowserNow();
});

test("closeBrowserIfIdle skips closing while another capture is active and closes once idle", async () => {
  pool._resetForTest();
  let closeCalls = 0;
  const fakeBrowser = {
    isConnected: () => true,
    close: async () => {
      closeCalls += 1;
    },
  };
  await pool.getBrowser({ launch: async () => fakeBrowser });

  let releaseJob;
  const blocker = new Promise((resolve) => {
    releaseJob = resolve;
  });
  pool.enqueueOutageCapture(301, () => blocker);
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(await pool.closeBrowserIfIdle(), false);
  assert.equal(closeCalls, 0);

  releaseJob();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(await pool.closeBrowserIfIdle(), true);
  assert.equal(closeCalls, 1);
});

test("captureUrl failFastIfBusy rejects with BUSY when pool slots are full", async () => {
  pool._resetForTest();
  let releaseJobs;
  const blocker = new Promise((resolve) => {
    releaseJobs = resolve;
  });

  pool.enqueueOutageCapture(201, () => blocker);
  pool.enqueueOutageCapture(202, () => blocker);

  await assert.rejects(
    () =>
      pool.captureUrl("https://jabarprov.go.id/", {
        failFastIfBusy: true,
        assertSafe: async () => true,
      }),
    (err) => err.code === "BUSY"
  );

  releaseJobs();
  await new Promise((r) => setTimeout(r, 20));
});
