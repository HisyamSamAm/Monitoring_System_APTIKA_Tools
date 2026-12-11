const http = require("node:http");
const https = require("node:https");
const { assertSafeTargetUrl } = require("../security/urlGuard");

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_WARNING_MS = 5_000;
const DEFAULT_RETRY_DELAY_MS = 2_000;
const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 32 * 1024;

// Shared keep-alive agents for fast, zero-dependency probing of 329+ OPD targets.
// Note: rejectUnauthorized: false is used ONLY for availability probing; sslWorker validates TLS certificates separately.
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 30 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 30, rejectUnauthorized: false });

function nativeHttpTransport(targetUrl, { headers, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const isHttps = parsed.protocol === "https:";
    const mod = isHttps ? https : http;
    const req = mod.request(
      parsed,
      {
        method: "GET",
        headers,
        agent: isHttps ? httpsAgent : httpAgent,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        let total = 0;
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          const snippet = Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString("utf8");
          resolve({
            status: res.statusCode || 0,
            headers: res.headers || {},
            text: async () => snippet,
          });
        };

        res.on("data", (chunk) => {
          if (total < MAX_BODY_BYTES) {
            chunks.push(chunk);
            total += chunk.length;
          }
          if (total >= MAX_BODY_BYTES) {
            res.destroy();
            done();
          }
        });
        res.on("end", done);
        res.on("close", done);
        res.on("error", (err) => {
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(Object.assign(new Error(`Timeout (${timeoutMs}ms)`), { name: "TimeoutError" }));
    });
    req.on("error", reject);
    req.end();
  });
}

const AUTH_REDIRECT_PATTERN = /(\/login|\/signin|\/auth|\/realms\/|\/sso|\/oauth|openid-connect)/i;

function getHeader(headers, key) {
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get(key) || "");
  const found = Object.keys(headers).find((k) => k.toLowerCase() === key.toLowerCase());
  return found ? String(headers[found] || "") : "";
}

function normalizeUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) return `https://${s}`;
  return s;
}

async function readBodySnippet(res, maxBytes = MAX_BODY_BYTES) {
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (total < maxBytes) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(Buffer.from(value));
          total += value.byteLength;
        }
      }
    } catch {
      // ignore stream abort errors
    } finally {
      reader.cancel().catch(() => {});
    }
    return Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8");
  }
  if (typeof res.text === "function") {
    const txt = await res.text().catch(() => "");
    return String(txt || "").slice(0, maxBytes);
  }
  return "";
}

function classifyHttpResponse({
  statusCode,
  headers,
  bodySnippet = "",
  responseTimeMs = 0,
  app = {},
  finalUrl = app.url || "",
}) {
  const warningMs = Number(app.warningThresholdMs || DEFAULT_WARNING_MS);
  const accepted = new Set((app.acceptedStatuses || []).map((s) => String(s).trim()));
  const server = getHeader(headers, "server").toLowerCase();
  const cfMitigated = getHeader(headers, "cf-mitigated").toLowerCase();
  const cfRay = getHeader(headers, "cf-ray");
  const contentType = getHeader(headers, "content-type").toLowerCase();

  const slow = responseTimeMs > warningMs;

  // 1. Explicit Cloudflare origin errors & HTTP 5xx are ALWAYS OFFLINE
  if (statusCode >= 500) {
    const cfOriginNote =
      statusCode >= 520 && statusCode <= 526
        ? `Cloudflare Origin Error (HTTP ${statusCode})`
        : `Server Error (HTTP ${statusCode})`;
    return {
      isUp: false,
      status: "OFFLINE",
      statusCode,
      responseTimeMs,
      isWafProtected: false,
      reason: cfOriginNote,
      finalUrl,
    };
  }

  // 2. HTTP 2xx success — verify optional expectedKeyword and non-empty HTML
  if (statusCode >= 200 && statusCode < 300) {
    if (app.expectedKeyword) {
      const kw = String(app.expectedKeyword).trim();
      if (kw && !bodySnippet.toLowerCase().includes(kw.toLowerCase())) {
        return {
          isUp: false,
          status: "OFFLINE",
          statusCode,
          responseTimeMs,
          isWafProtected: false,
          reason: `Keyword wajib "${kw}" tidak ditemukan pada respons`,
          finalUrl,
        };
      }
    }
    if (contentType.includes("text/html") && bodySnippet.trim().length === 0) {
      return {
        isUp: false,
        status: "OFFLINE",
        statusCode,
        responseTimeMs,
        isWafProtected: false,
        reason: `HTTP ${statusCode} mengembalikan halaman HTML kosong`,
        finalUrl,
      };
    }
    return {
      isUp: true,
      status: slow ? "WARNING" : "ONLINE",
      statusCode,
      responseTimeMs,
      isWafProtected: false,
      reason: slow
        ? `Respons lambat (${responseTimeMs}ms, HTTP ${statusCode})`
        : `HTTP ${statusCode} OK — halaman merespons normal`,
      finalUrl,
    };
  }

  // 3. HTTP 3xx valid redirect (e.g. redirect to SSO / login page)
  if (statusCode >= 300 && statusCode < 400) {
    return {
      isUp: true,
      status: slow ? "WARNING" : "ONLINE",
      statusCode,
      responseTimeMs,
      isWafProtected: false,
      reason: `Redirect valid ke halaman autentikasi/tujuan (HTTP ${statusCode})`,
      finalUrl,
    };
  }

  // 4. HTTP 401 / 403 WAF or Auth protection (e.g., Cloudflare Managed Challenge on JabarCloud domains)
  const isCloudflareChallenge =
    statusCode === 403 &&
    (cfMitigated === "challenge" ||
      (server.includes("cloudflare") && Boolean(cfRay)) ||
      /jabarcloud|status layanan/i.test(bodySnippet));

  if (isCloudflareChallenge || statusCode === 401 || accepted.has(String(statusCode))) {
    return {
      isUp: true,
      status: slow ? "WARNING" : "ONLINE",
      statusCode,
      responseTimeMs,
      isWafProtected: statusCode === 403 || isCloudflareChallenge,
      reason: isCloudflareChallenge
        ? "Aktif (Dilindungi WAF Cloudflare — HTTP 403; disarankan whitelist IP/header monitor)"
        : `Aktif (Memerlukan autentikasi/akses khusus — HTTP ${statusCode})`,
      finalUrl,
    };
  }

  // 5. Remaining 4xx (404, 410, 403 non-WAF without acceptedStatuses, etc.)
  return {
    isUp: false,
    status: "OFFLINE",
    statusCode,
    responseTimeMs,
    isWafProtected: false,
    reason: `Halaman tidak tersedia (HTTP ${statusCode})`,
    finalUrl,
  };
}

function buildProbeHeaders(env = process.env) {
  const headers = {
    "User-Agent": "APTIKA-Monitor/2.0 (+https://diskominfo.jabarprov.go.id)",
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
  };
  const customHeaderName = String(env.MONITOR_BYPASS_HEADER_NAME || "").trim();
  const customHeaderValue = String(env.MONITOR_BYPASS_HEADER_VALUE || "").trim();
  if (customHeaderName && customHeaderValue) {
    headers[customHeaderName] = customHeaderValue;
  }
  return headers;
}

async function runSingleAttempt(app, options = {}) {
  const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const transport = options.transport || ((url, init) => nativeHttpTransport(url, { ...init, timeoutMs }));
  const allowPrivate = options.allowPrivate;
  const followRedirects = app.followRedirects !== false;
  const headers = buildProbeHeaders(options.env || process.env);

  let currentUrl = normalizeUrl(app.url);
  const startTime = Date.now();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = await assertSafeTargetUrl(currentUrl, {
      allowPrivate,
      resolveDns: !options.transport,
    });

    const response = await transport(parsed.href, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const elapsedMs = Date.now() - startTime;
    const status = response.status;

    if (status >= 300 && status < 400) {
      const loc = getHeader(response.headers, "location");
      if (!followRedirects || !loc) {
        return classifyHttpResponse({
          statusCode: status,
          headers: response.headers,
          bodySnippet: "",
          responseTimeMs: elapsedMs,
          app,
          finalUrl: parsed.href,
        });
      }

      const nextUrl = new URL(loc, parsed.href);
      // Stop cleanly on SSO / login redirects so cookie-less OIDC hops (e.g. SmartJabar -> Keycloak) do not false-fail
      if (AUTH_REDIRECT_PATTERN.test(nextUrl.pathname) || nextUrl.hostname !== parsed.hostname) {
        return classifyHttpResponse({
          statusCode: status,
          headers: response.headers,
          bodySnippet: "",
          responseTimeMs: elapsedMs,
          app,
          finalUrl: nextUrl.href,
        });
      }

      currentUrl = nextUrl.href;
      continue;
    }

    const snippet = await readBodySnippet(response, MAX_BODY_BYTES);
    return classifyHttpResponse({
      statusCode: status,
      headers: response.headers,
      bodySnippet: snippet,
      responseTimeMs: elapsedMs,
      app,
      finalUrl: parsed.href,
    });
  }

  return {
    isUp: false,
    status: "OFFLINE",
    statusCode: null,
    responseTimeMs: Date.now() - startTime,
    isWafProtected: false,
    reason: "Terlalu banyak redirect (> 5 hop)",
    finalUrl: currentUrl,
  };
}

async function validateApplicationResponse(app, options = {}) {
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const startTime = Date.now();

  try {
    await assertSafeTargetUrl(normalizeUrl(app.url), { allowPrivate: options.allowPrivate });
  } catch (ssrfErr) {
    return {
      isUp: false,
      status: "OFFLINE",
      statusCode: null,
      responseTimeMs: Date.now() - startTime,
      isWafProtected: false,
      reason: ssrfErr.message,
      finalUrl: app.url || "",
    };
  }

  let lastResult = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const attemptStart = Date.now();
    try {
      const result = await runSingleAttempt(app, options);
      if (result.isUp) return result;
      lastResult = result;
    } catch (err) {
      const msg =
        err?.name === "TimeoutError"
          ? `Timeout (${options.timeoutMs || DEFAULT_TIMEOUT_MS}ms)`
          : err?.cause?.code || err?.message || "Gagal terhubung ke server";
      lastResult = {
        isUp: false,
        status: "OFFLINE",
        statusCode: null,
        responseTimeMs: Date.now() - attemptStart,
        isWafProtected: false,
        reason: String(msg),
        finalUrl: app.url || "",
      };
    }

    if (attempt === 1 && retryDelayMs > 0) {
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }
  }

  return lastResult;
}

module.exports = {
  classifyHttpResponse,
  validateApplicationResponse,
  buildProbeHeaders,
  normalizeUrl,
};
