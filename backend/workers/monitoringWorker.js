const sharp = require("sharp");
const prisma = require("../src/shared/db/prisma");
const { assertSafeTargetUrl } = require("../src/shared/security/urlGuard");
const { createScreenshotStorage } = require("../src/shared/storage/screenshotStorage");

const INTERVAL_HOURS = Number.parseInt(process.env.SCREENSHOT_INTERVAL_HOURS || "24", 10) || 24;
const INTERVAL_MS = INTERVAL_HOURS * 60 * 60 * 1000;
const CONCURRENCY = 2; // Free-tier RAM friendly
const NAV_TIMEOUT_MS = 15_000;
const INITIAL_DELAY_MS = 15_000;
const IDLE_CLOSE_MS = 30_000;
const CHROME_EXECUTABLE_PATH = process.env.CHROME_EXECUTABLE_PATH || undefined;

let browserInstance = null;
let browserLaunchPromise = null;
let idleCloseTimer = null;
let isRunning = false;
let stopRequested = false;
let timeoutHandle = null;

function sanitizeSegment(value, fallback) {
  if (!value) return fallback;
  const cleaned = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (cleaned || fallback).slice(0, 60);
}

function formatTimestampTag(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
}

function scheduleIdleClose() {
  if (idleCloseTimer) clearTimeout(idleCloseTimer);
  idleCloseTimer = setTimeout(async () => {
    if (browserInstance && !isRunning) {
      await browserInstance.close().catch(() => {});
      browserInstance = null;
    }
  }, IDLE_CLOSE_MS);
  if (typeof idleCloseTimer.unref === "function") idleCloseTimer.unref();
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
          executablePath: CHROME_EXECUTABLE_PATH,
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

async function closeBrowserNow() {
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = null;
  }
  if (browserInstance) {
    const b = browserInstance;
    browserInstance = null;
    await b.close().catch(() => {});
  }
}

async function captureSingleApp(app, deps = {}) {
  if (!app?.url) return null;
  const db = deps.prisma || prisma;
  const storage = deps.storage || createScreenshotStorage();

  try {
    await assertSafeTargetUrl(app.url, { resolveDns: true });
  } catch (err) {
    console.warn(`[monitoringWorker] Melewati ${app.name}: ${err.message}`);
    return null;
  }

  const now = deps.now ? deps.now() : new Date();
  const opdFolder = sanitizeSegment(app.department?.code, "misc");
  const slug = sanitizeSegment(app.name, `app-${app.id}`);
  const relativeKey = `${opdFolder}/${slug}-${formatTimestampTag(now)}.webp`;

  let context = null;
  try {
    const browser = await getBrowser(deps);
    context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true });
    const page = await context.newPage();

    await page
      .goto(app.url, { timeout: NAV_TIMEOUT_MS, waitUntil: "domcontentloaded" })
      .catch((err) => console.warn(`  gagal buka ${app.name}: ${err.message}`));

    await page.waitForTimeout(1000);
    const pngBuffer = await page.screenshot({ fullPage: false });
    await context.close();
    context = null;

    const webpBuffer = await sharp(pngBuffer).webp({ quality: 70 }).toBuffer();
    await storage.save(relativeKey, webpBuffer);

    const latestLog = await db.monitoringLog.findFirst({
      where: { applicationId: app.id },
      orderBy: { checkedAt: "desc" },
      select: { id: true },
    });

    const record = await db.screenshot.create({
      data: {
        applicationId: app.id,
        monitoringLogId: latestLog?.id ?? null,
        filePath: relativeKey,
        storageProvider: storage.provider,
      },
    });

    scheduleIdleClose();
    return record;
  } catch (err) {
    console.error(`  gagal screenshot ${app.name}:`, err.message);
    return null;
  } finally {
    if (context) await context.close().catch(() => {});
  }
}

async function runInChunks(items, size, worker) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(worker));
  }
}

async function runMonitoringBatch(deps = {}) {
  const db = deps.prisma || prisma;
  const startedAt = Date.now();
  try {
    const apps = await db.application.findMany({
      where: { isActive: true, status: { not: "MAINTENANCE" } },
      include: { department: true },
    });
    const withUrl = apps.filter((a) => a.url);
    await runInChunks(withUrl, CONCURRENCY, (app) => captureSingleApp(app, deps));
    console.log(`📸 [monitoringWorker] selesai — ${withUrl.length} aplikasi dalam ${((Date.now() - startedAt) / 1000).toFixed(1)}d`);
  } catch (err) {
    console.error("❌ [monitoringWorker] gagal batch:", err.message);
  } finally {
    // Free ~250 MB RAM immediately after batch finishes (Free-Tier friendly)
    await closeBrowserNow();
  }
}

async function loop() {
  if (stopRequested) return;
  if (isRunning) {
    timeoutHandle = setTimeout(loop, INTERVAL_MS);
    return;
  }
  isRunning = true;
  const startedAt = Date.now();
  await runMonitoringBatch();
  const elapsed = Date.now() - startedAt;
  isRunning = false;
  if (stopRequested) return;
  timeoutHandle = setTimeout(loop, Math.max(60_000, INTERVAL_MS - elapsed));
}

function startMonitoringWorker() {
  stopRequested = false;
  console.log(`📸 [monitoringWorker] Batch screenshot terjadwal setiap ${INTERVAL_HOURS} jam (concurrency ${CONCURRENCY}).`);
  timeoutHandle = setTimeout(loop, INITIAL_DELAY_MS);
}

async function stopMonitoringWorker() {
  stopRequested = true;
  if (timeoutHandle) {
    clearTimeout(timeoutHandle);
    timeoutHandle = null;
  }
  await closeBrowserNow();
}

module.exports = {
  startMonitoringWorker,
  stopMonitoringWorker,
  runMonitoringBatch,
  captureSingleApp,
  getBrowser,
  _resetBrowserForTest: () => {
    browserInstance = null;
    browserLaunchPromise = null;
  },
};
