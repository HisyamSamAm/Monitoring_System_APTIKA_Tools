const { AsyncLocalStorage } = require("node:async_hooks");
const sharp = require("sharp");
const { assertSafeTargetUrl } = require("../security/urlGuard");

const MAX_CONCURRENCY = 2;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NAV_TIMEOUT_MS = 15_000;
const IDLE_CLOSE_MS = 30_000;
const DEFAULT_WAIT_MS = 1_000;

const slotContext = new AsyncLocalStorage();

let browserInstance = null;
let browserLaunchPromise = null;
let idleCloseTimer = null;
let activeCount = 0;
const waitQueue = [];
const pendingOutageAppIds = new Set();

function clearIdleTimer() {
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = null;
  }
}

function scheduleIdleClose() {
  clearIdleTimer();
  idleCloseTimer = setTimeout(async () => {
    if (activeCount === 0 && waitQueue.length === 0 && browserInstance) {
      const b = browserInstance;
      browserInstance = null;
      await b.close().catch(() => {});
    }
  }, IDLE_CLOSE_MS);
  if (typeof idleCloseTimer.unref === "function") idleCloseTimer.unref();
}

function pumpQueue() {
  while (activeCount < MAX_CONCURRENCY && waitQueue.length > 0) {
    const next = waitQueue.shift();
    activeCount += 1;
    clearIdleTimer();

    Promise.resolve()
      .then(() => slotContext.run(true, next.fn))
      .then(next.resolve, next.reject)
      .finally(() => {
        activeCount = Math.max(0, activeCount - 1);
        pumpQueue();
        if (activeCount === 0 && waitQueue.length === 0) {
          scheduleIdleClose();
        }
      });
  }
}

function runInSlot(fn, { failFastIfBusy = false } = {}) {
  if (slotContext.getStore() === true) {
    return Promise.resolve().then(fn);
  }
  if (failFastIfBusy && (activeCount >= MAX_CONCURRENCY || waitQueue.length > 0)) {
    const err = new Error("Capture screenshot sedang sibuk, coba sebentar lagi.");
    err.code = "BUSY";
    err.status = 429;
    return Promise.reject(err);
  }
  return new Promise((resolve, reject) => {
    waitQueue.push({ fn, resolve, reject });
    pumpQueue();
  });
}

async function isRequestUrlAllowed(rawUrl, options = {}) {
  const value = String(rawUrl || "").trim();
  if (!value) return false;
  if (value === "about:blank" || value.startsWith("data:") || value.startsWith("blob:")) {
    return true;
  }
  try {
    await assertSafeTargetUrl(value, { resolveDns: true, ...options });
    return true;
  } catch {
    return false;
  }
}

async function getBrowser(options = {}) {
  if (browserInstance && browserInstance.isConnected()) {
    return browserInstance;
  }
  if (!browserLaunchPromise) {
    const launchFn =
      options.launch ||
      (() => {
        const { chromium } = require("playwright");
        return chromium.launch({
          headless: true,
          executablePath: process.env.CHROME_EXECUTABLE_PATH || undefined,
          args: ["--no-sandbox", "--disable-dev-shm-usage"],
        });
      });

    browserLaunchPromise = Promise.resolve()
      .then(() => launchFn())
      .then((b) => {
        browserInstance = b;
        return b;
      })
      .finally(() => {
        browserLaunchPromise = null;
      });
  }
  return browserLaunchPromise;
}

async function captureUrl(targetUrl, options = {}) {
  const safeCheck = options.assertSafe || ((u) => assertSafeTargetUrl(u, { resolveDns: true }));
  await safeCheck(targetUrl);

  const navTimeoutMs = options.navTimeoutMs ?? NAV_TIMEOUT_MS;
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;

  return runInSlot(
    async () => {
      let context = null;
      try {
        const browser = await getBrowser(options);
        context = await browser.newContext({
          viewport: { width: 1280, height: 720 },
          ignoreHTTPSErrors: true,
        });
        const page = await context.newPage();

        const urlGuardOpts = options.dnsLookup ? { dnsLookup: options.dnsLookup } : {};

        await page.route("**/*", async (route) => {
          const requestUrl = String(route.request().url() || "").trim();
          if (
            requestUrl === "about:blank" ||
            requestUrl.startsWith("data:") ||
            requestUrl.startsWith("blob:")
          ) {
            await route.continue();
            return;
          }

          if (!(await isRequestUrlAllowed(requestUrl, urlGuardOpts))) {
            await route.abort("blockedbyclient");
            return;
          }

          // Playwright skips page.route on Chromium-followed HTTP redirects, so follow hops manually with SSRF validation on every Location target.
          let currentUrl = requestUrl;
          let currentMethod =
            typeof route.request().method === "function" ? route.request().method() : "GET";

          try {
            for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
              const response = await route.fetch({
                url: currentUrl,
                method: currentMethod,
                maxRedirects: 0,
              });
              const status = typeof response.status === "function" ? response.status() : 200;

              if (!REDIRECT_STATUSES.has(status)) {
                await route.fulfill({ response });
                return;
              }

              const headers = typeof response.headers === "function" ? response.headers() : {};
              const location = headers.location || headers.Location;
              if (typeof response.dispose === "function") {
                await response.dispose().catch(() => {});
              }

              if (!location || hop === MAX_REDIRECTS) {
                await route.abort("blockedbyclient");
                return;
              }

              let nextUrl;
              try {
                nextUrl = new URL(location, currentUrl).toString();
              } catch {
                await route.abort("blockedbyclient");
                return;
              }

              if (!(await isRequestUrlAllowed(nextUrl, urlGuardOpts))) {
                await route.abort("blockedbyclient");
                return;
              }

              if (status === 303 || ((status === 301 || status === 302) && currentMethod === "POST")) {
                currentMethod = "GET";
              }
              currentUrl = nextUrl;
            }
          } catch {
            await route.abort("failed").catch(() => {});
          }
        });

        await page
          .goto(targetUrl, { timeout: navTimeoutMs, waitUntil: "domcontentloaded" })
          .catch(() => null);

        if (waitMs > 0) {
          await page.waitForTimeout(waitMs);
        }

        const pngBuffer = await page.screenshot({ fullPage: false });
        await context.close();
        context = null;

        return await sharp(pngBuffer).webp({ quality: 70 }).toBuffer();
      } finally {
        if (context) await context.close().catch(() => {});
      }
    },
    { failFastIfBusy: Boolean(options.failFastIfBusy) }
  );
}

function enqueueOutageCapture(appId, taskFn) {
  if (appId == null || typeof taskFn !== "function") return false;
  if (pendingOutageAppIds.has(appId)) return false;

  pendingOutageAppIds.add(appId);
  runInSlot(async () => {
    try {
      await taskFn();
    } finally {
      pendingOutageAppIds.delete(appId);
    }
  }).catch((err) => {
    console.warn(`[chromiumPool] Outage capture gagal untuk app ${appId}:`, err?.message || err);
  });
  return true;
}

async function closeBrowserNow() {
  clearIdleTimer();
  if (browserInstance) {
    const b = browserInstance;
    browserInstance = null;
    await b.close().catch(() => {});
  }
}

async function closeBrowserIfIdle() {
  if (activeCount > 0 || waitQueue.length > 0) return false;
  await closeBrowserNow();
  return true;
}

function getStats() {
  return {
    active: activeCount,
    queued: waitQueue.length,
    hasBrowser: Boolean(browserInstance && browserInstance.isConnected()),
  };
}

function _resetForTest() {
  clearIdleTimer();
  browserInstance = null;
  browserLaunchPromise = null;
  activeCount = 0;
  waitQueue.length = 0;
  pendingOutageAppIds.clear();
}

module.exports = {
  MAX_CONCURRENCY,
  isRequestUrlAllowed,
  getBrowser,
  captureUrl,
  enqueueOutageCapture,
  closeBrowserNow,
  closeBrowserIfIdle,
  getStats,
  _resetForTest,
};
