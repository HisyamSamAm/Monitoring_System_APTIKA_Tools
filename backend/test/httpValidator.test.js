const assert = require("node:assert/strict");
const test = require("node:test");

const {
  classifyHttpResponse,
  validateApplicationResponse,
} = require("../src/shared/checker/httpValidator");

test("classifyHttpResponse classifies 200 OK fast as ONLINE and slow (>5000ms) as WARNING", () => {
  const fast = classifyHttpResponse({
    statusCode: 200,
    headers: { "content-type": "text/html" },
    bodySnippet: "<html><body>Selamat datang</body></html>",
    responseTimeMs: 180,
    app: { url: "https://jabarprov.go.id/" },
  });
  assert.equal(fast.isUp, true);
  assert.equal(fast.status, "ONLINE");
  assert.equal(fast.isWafProtected, false);

  const slow = classifyHttpResponse({
    statusCode: 200,
    headers: { "content-type": "text/html" },
    bodySnippet: "<html><body>Slow</body></html>",
    responseTimeMs: 6200,
    app: { url: "https://jabarprov.go.id/" },
  });
  assert.equal(slow.isUp, true);
  assert.equal(slow.status, "WARNING");
});

test("classifyHttpResponse prevents false negatives on Cloudflare WAF 403 (PSTR, Sitenor, DIBA PKLK, WJYIP)", () => {
  const waf = classifyHttpResponse({
    statusCode: 403,
    headers: { server: "cloudflare", "cf-mitigated": "challenge", "content-type": "text/html" },
    bodySnippet: "<title>Status Layanan & Akses Layanan JabarCloud</title>",
    responseTimeMs: 90,
    app: { url: "https://pstr-jabar.jabarprov.go.id/" },
  });
  assert.equal(waf.isUp, true);
  assert.equal(waf.status, "ONLINE");
  assert.equal(waf.isWafProtected, true);
  assert.match(waf.reason, /WAF/i);
});

test("classifyHttpResponse marks Cloudflare origin errors 520-526 and 5xx as OFFLINE", () => {
  for (const code of [500, 502, 503, 520, 521, 522, 523, 524, 525, 526]) {
    const res = classifyHttpResponse({
      statusCode: code,
      headers: { server: "cloudflare" },
      bodySnippet: "Origin error",
      responseTimeMs: 250,
      app: { url: "https://down.jabarprov.go.id/" },
    });
    assert.equal(res.isUp, false, `HTTP ${code} must be OFFLINE`);
    assert.equal(res.status, "OFFLINE");
  }
});

test("classifyHttpResponse validates expectedKeyword when configured", () => {
  const missing = classifyHttpResponse({
    statusCode: 200,
    headers: { "content-type": "text/html" },
    bodySnippet: "<html><body>Maintenance Page</body></html>",
    responseTimeMs: 120,
    app: { url: "https://portal.jabarprov.go.id/", expectedKeyword: "Portal Jabar" },
  });
  assert.equal(missing.isUp, false);
  assert.equal(missing.status, "OFFLINE");
  assert.match(missing.reason, /Keyword/i);

  const present = classifyHttpResponse({
    statusCode: 200,
    headers: { "content-type": "text/html" },
    bodySnippet: "<html><body>Portal Jabar Resmi</body></html>",
    responseTimeMs: 120,
    app: { url: "https://portal.jabarprov.go.id/", expectedKeyword: "Portal Jabar" },
  });
  assert.equal(present.isUp, true);
  assert.equal(present.status, "ONLINE");
});

test("validateApplicationResponse uses clean headers (fixing SSO Digital Services) and handles SSO SmartJabar auth redirect safely", async () => {
  let sentHeaders = null;
  const ssoClean = await validateApplicationResponse(
    { url: "https://sso.digitalservice.jabarprov.go.id/" },
    {
      allowPrivate: true,
      retryDelayMs: 1,
      transport: async (url, init) => {
        sentHeaders = init.headers;
        return {
          status: 200,
          headers: new Headers({ "content-type": "text/html" }),
          text: async () => "<html><title>Welcome to Keycloak</title></html>",
        };
      },
    }
  );
  assert.equal(ssoClean.isUp, true);
  assert.equal(ssoClean.status, "ONLINE");
  assert.match(sentHeaders["User-Agent"], /APTIKA-Monitor/i);
  assert.equal(sentHeaders["Accept-Language"], undefined);

  // SmartJabar 302 -> /login -> external sso.jabarprov.go.id/realms/...
  let hops = 0;
  const smartJabar = await validateApplicationResponse(
    { url: "https://smartjabar.jabarprov.go.id/" },
    {
      allowPrivate: true,
      retryDelayMs: 1,
      transport: async (url) => {
        hops += 1;
        if (url === "https://smartjabar.jabarprov.go.id/") {
          return {
            status: 302,
            headers: new Headers({ location: "https://smartjabar.jabarprov.go.id/login", server: "nginx/1.23.2" }),
            text: async () => "",
          };
        }
        return {
          status: 302,
          headers: new Headers({ location: "https://sso.jabarprov.go.id/realms/ssojabar/protocol/openid-connect/auth" }),
          text: async () => "",
        };
      },
    }
  );
  assert.equal(smartJabar.isUp, true);
  assert.equal(smartJabar.status, "ONLINE");
  assert.equal(hops, 1); // stops cleanly when first hop redirects to /login
});

test("validateApplicationResponse retries once on transient failure (flap dampening) and blocks SSRF", async () => {
  let attempts = 0;
  const recovered = await validateApplicationResponse(
    { url: "https://flaky.jabarprov.go.id/" },
    {
      allowPrivate: true,
      retryDelayMs: 1,
      transport: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("ETIMEDOUT");
        return {
          status: 200,
          headers: new Headers({ "content-type": "text/html" }),
          text: async () => "<html>OK</html>",
        };
      },
    }
  );
  assert.equal(attempts, 2);
  assert.equal(recovered.isUp, true);
  assert.equal(recovered.status, "ONLINE");

  let failAttempts = 0;
  const stillDown = await validateApplicationResponse(
    { url: "https://dead.jabarprov.go.id/" },
    {
      allowPrivate: true,
      retryDelayMs: 1,
      transport: async () => {
        failAttempts += 1;
        const err = new Error("connect failed");
        err.cause = { code: "ECONNREFUSED" };
        throw err;
      },
    }
  );
  assert.equal(failAttempts, 2);
  assert.equal(stillDown.isUp, false);
  assert.equal(stillDown.status, "OFFLINE");
  assert.equal(stillDown.reason, "ECONNREFUSED");

  // SSRF blocked before calling transport
  let transportCalled = false;
  const ssrf = await validateApplicationResponse(
    { url: "http://10.200.26.24/" },
    {
      allowPrivate: false,
      retryDelayMs: 1,
      transport: async () => {
        transportCalled = true;
        return { status: 200, headers: new Headers(), text: async () => "ok" };
      },
    }
  );
  assert.equal(transportCalled, false);
  assert.equal(ssrf.isUp, false);
  assert.match(ssrf.reason, /SSRF|privat/i);
});
