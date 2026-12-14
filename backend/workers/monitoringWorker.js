const prisma = require("../src/shared/db/prisma");
const { createScreenshotStorage } = require("../src/shared/storage/screenshotStorage");
const chromiumPool = require("../src/shared/browser/chromiumPool");
const { sanitizeSegment } = require("../src/shared/utils/sanitize");
const { runInChunks } = require("../src/shared/utils/chunk");

const INTERVAL_HOURS = Number.parseInt(process.env.SCREENSHOT_INTERVAL_HOURS || "24", 10) || 24;
const INTERVAL_MS = INTERVAL_HOURS * 60 * 60 * 1000;
const CONCURRENCY = chromiumPool.MAX_CONCURRENCY; // Free-tier RAM friendly
const INITIAL_DELAY_MS = 15_000;

let isRunning = false;
let stopRequested = false;
let timeoutHandle = null;

function formatTimestampTag(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}`;
}

async function captureSingleApp(app, deps = {}) {
  if (!app?.url) return null;
  const db = deps.prisma || prisma;
  const storage = deps.storage || createScreenshotStorage();

  const now = deps.now ? deps.now() : new Date();
  const opdFolder = sanitizeSegment(app.department?.code, "misc", 60);
  const slug = sanitizeSegment(app.name, `app-${app.id}`, 60);
  const relativeKey = `${opdFolder}/${slug}-${formatTimestampTag(now)}.webp`;

  try {
    const webpBuffer = await chromiumPool.captureUrl(app.url, {
      launch: deps.launch,
      assertSafe: deps.assertSafe,
      navTimeoutMs: deps.navTimeoutMs,
      waitMs: deps.waitMs,
    });
    await storage.save(relativeKey, webpBuffer);

    const latestLog = await db.monitoringLog.findFirst({
      where: { applicationId: app.id },
      orderBy: { checkedAt: "desc" },
      select: { id: true },
    });

    return await db.screenshot.create({
      data: {
        applicationId: app.id,
        monitoringLogId: latestLog?.id ?? null,
        filePath: relativeKey,
        storageProvider: storage.provider,
      },
    });
  } catch (err) {
    console.warn(`[monitoringWorker] Gagal screenshot ${app.name}: ${err.message}`);
    return null;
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
    // Free ~250 MB RAM immediately after batch finishes only when no outage/on-demand captures are active or queued
    await chromiumPool.closeBrowserIfIdle();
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
  await chromiumPool.closeBrowserNow();
}

module.exports = {
  startMonitoringWorker,
  stopMonitoringWorker,
  runMonitoringBatch,
  captureSingleApp,
  getBrowser: chromiumPool.getBrowser,
  _resetBrowserForTest: chromiumPool._resetForTest,
};
