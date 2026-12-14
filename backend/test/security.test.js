const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");

process.env.VERCEL = "1";

const { assertSafeTargetUrl } = require("../src/shared/security/urlGuard");
const { createApp } = require("../src/app");

test("assertSafeTargetUrl blocks file://, loopback, link-local, RFC1918, IPv6-mapped, and .internal hosts", async () => {
  const blocked = [
    "file:///etc/passwd",
    "ftp://example.com/",
    "http://127.0.0.1:3001/api/health/live",
    "http://localhost:3000/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.200.26.24/",
    "http://192.168.1.1/",
    "http://172.16.0.5/",
    "http://wa-bot.railway.internal:3005/api/send-wa",
  ];

  for (const url of blocked) {
    await assert.rejects(() => assertSafeTargetUrl(url), `Expected SSRF block for ${url}`);
  }

  // DNS rebinding to RFC1918
  await assert.rejects(
    () => assertSafeTargetUrl("https://evil.example.com/", {
      dnsLookup: async () => [{ address: "10.0.3.13", family: 4 }],
    }),
    /privat|internal/i
  );

  // Public IP allowed
  const ok = await assertSafeTargetUrl("https://jabarprov.go.id/", {
    dnsLookup: async () => [{ address: "103.147.154.10", family: 4 }],
  });
  assert.equal(ok.hostname, "jabarprov.go.id");

  // Loopback allowed ONLY when allowPrivate: true
  const localOk = await assertSafeTargetUrl("http://127.0.0.1:3000/", { allowPrivate: true });
  assert.equal(localOk.hostname, "127.0.0.1");
});

test("createApp sets helmet security headers, strips X-Powered-By, and enforces CORS_ORIGIN", async (t) => {
  const prevCors = process.env.CORS_ORIGIN;
  process.env.CORS_ORIGIN = "https://monitoring-system-aptika.vercel.app";
  t.after(() => { process.env.CORS_ORIGIN = prevCors; });

  const app = createApp({ startWorkers: false });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();

  try {
    const allowed = await fetch(`http://127.0.0.1:${port}/api/health/live`, {
      headers: { Origin: "https://monitoring-system-aptika.vercel.app" },
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("x-powered-by"), null);
    assert.equal(allowed.headers.get("x-content-type-options"), "nosniff");
    assert.equal(allowed.headers.get("access-control-allow-origin"), "https://monitoring-system-aptika.vercel.app");

    const denied = await fetch(`http://127.0.0.1:${port}/api/health/live`, {
      headers: { Origin: "https://evil.example.net" },
    });
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
