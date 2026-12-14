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

test("captureUrl enforces page.route SSRF guard before navigation and returns WebP buffer", async () => {
  pool._resetForTest();
  const routeDecisions = [];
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
      // Simulate a redirect/subresource trying to reach cloud metadata
      await registeredRouteHandler({
        request: () => ({ url: () => "http://169.254.169.254/latest/meta-data/" }),
        abort: async (reason) => routeDecisions.push(["abort", reason]),
        continue: async () => routeDecisions.push(["continue"]),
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
    waitMs: 0,
  });

  assert.equal(Buffer.isBuffer(webp), true);
  assert.equal(webp.subarray(0, 4).toString("ascii"), "RIFF");
  assert.deepEqual(routeDecisions, [["abort", "blockedbyclient"]]);
  await pool.closeBrowserNow();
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
