const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  createScreenshotStorage,
  signScreenshotUrl,
  verifyScreenshotSignature,
} = require("../src/shared/storage/screenshotStorage");
const monitoringWorker = require("../workers/monitoringWorker");

test("local screenshotStorage saves, reads, deletes WebP files and blocks path traversal", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aptika-ss-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const storage = createScreenshotStorage({ provider: "local", screenshotsDir: dir });
  const buf = Buffer.from("RIFFxxxxWEBPVP8 ");

  await storage.save("disdik/portal-20261211-1000.webp", buf);
  const fullPath = path.join(dir, "disdik", "portal-20261211-1000.webp");
  assert.equal(fs.existsSync(fullPath), true);

  await assert.rejects(() => storage.save("../escape.webp", buf), /tidak valid|traversal/i);
  await assert.rejects(() => storage.delete("../../windows/system32/cmd.exe"), /tidak valid|traversal/i);

  const deleted = await storage.delete("disdik/portal-20261211-1000.webp");
  assert.equal(deleted, true);
  assert.equal(fs.existsSync(fullPath), false);
});

test("signScreenshotUrl and verifyScreenshotSignature enforce HMAC expiry and tamper detection", () => {
  const secret = "super-secret-jwt-key-for-hmac-signing-32c";
  const nowSec = Math.floor(Date.now() / 1000);
  const signedPath = signScreenshotUrl("123", { secret, ttlSeconds: 900, nowSec });
  const parsed = new URL(`http://local${signedPath}`);
  const exp = parsed.searchParams.get("exp");
  const sig = parsed.searchParams.get("sig");

  assert.equal(verifyScreenshotSignature("123", exp, sig, secret, nowSec + 10), true);
  assert.equal(verifyScreenshotSignature("124", exp, sig, secret, nowSec + 10), false); // tampered ID
  assert.equal(verifyScreenshotSignature("123", exp, sig, secret, nowSec + 1000), false); // expired
  assert.equal(verifyScreenshotSignature("123", exp, "deadbeef", secret, nowSec + 10), false);
});

test("supabase screenshotStorage sends authenticated POST/DELETE via native fetch", async () => {
  const calls = [];
  const storage = createScreenshotStorage({
    provider: "supabase",
    supabaseUrl: "https://demo.supabase.co",
    supabaseKey: "service-role-secret",
    bucket: "screenshots",
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, auth: init.headers.Authorization });
      return { ok: true, status: 200 };
    },
  });

  await storage.save("dlh/pstr.webp", Buffer.from("webp"));
  await storage.delete("dlh/pstr.webp");

  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "POST");
  assert.match(calls[0].url, /\/storage\/v1\/object\/screenshots\/dlh\/pstr\.webp$/);
  assert.equal(calls[0].auth, "Bearer service-role-secret");
  assert.equal(calls[1].method, "DELETE");

  // Non-404 delete failure MUST throw so retentionWorker preserves DB row for retry
  const failingStorage = createScreenshotStorage({
    provider: "supabase",
    supabaseUrl: "https://demo.supabase.co",
    supabaseKey: "service-role-secret",
    bucket: "screenshots",
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  await assert.rejects(() => failingStorage.delete("dlh/pstr.webp"), /HTTP 500/);
});

test("monitoringWorker.getBrowser deduplicates 5 concurrent cold-start launches into 1 Chromium instance", async () => {
  let launches = 0;
  const fakeBrowser = { isConnected: () => true, close: async () => {} };
  const fakeLauncher = async () => {
    launches += 1;
    await new Promise((r) => setTimeout(r, 15));
    return fakeBrowser;
  };

  monitoringWorker._resetBrowserForTest();
  const instances = await Promise.all(
    Array.from({ length: 5 }, () => monitoringWorker.getBrowser({ launch: fakeLauncher }))
  );

  assert.equal(launches, 1);
  assert.ok(instances.every((b) => b === fakeBrowser));
  await monitoringWorker.stopMonitoringWorker();
});
