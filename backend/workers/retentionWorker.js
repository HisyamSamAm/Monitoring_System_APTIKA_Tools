const prisma = require("../src/shared/db/prisma");
const { createScreenshotStorage } = require("../src/shared/storage/screenshotStorage");
const { ALLOWED_SCREENSHOT_RETENTION_DAYS } = require("../src/config/constants");
const { getSettings } = require("../src/modules/settings/settings.service");

const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // Setiap 6 jam
let isRunning = false;

async function getEffectiveRetentionPolicy(db = prisma, env = process.env) {
  const { screenshotRetentionDays, logRetentionHours } = await getSettings(db, env);
  return { screenshotRetentionDays, logRetentionHours };
}

async function rollupLatencyPercentiles(db = prisma, cutoffDate) {
  if (typeof db.$executeRawUnsafe !== "function") return 0;
  try {
    // Roll up MAX and P95 response_time_ms into uptime_daily_summaries (WIB day bucket) before raw logs expire
    const updated = await db.$executeRawUnsafe(
      `
      UPDATE "uptime_daily_summaries" AS s
      SET
        "max_response_ms" = GREATEST(COALESCE(s."max_response_ms", 0), agg."max_ms"),
        "p95_response_ms" = agg."p95_ms"
      FROM (
        SELECT
          "application_id",
          DATE(("checked_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta') AS "wib_date",
          MAX("response_time_ms")::int AS "max_ms",
          PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "response_time_ms")::int AS "p95_ms"
        FROM "monitoring_logs"
        WHERE "response_time_ms" IS NOT NULL
          AND "checked_at" < ($1::timestamptz AT TIME ZONE 'UTC')
        GROUP BY "application_id", "wib_date"
      ) AS agg
      WHERE s."application_id" = agg."application_id"
        AND s."date" = agg."wib_date"
      `,
      cutoffDate
    );
    return Number(updated) || 0;
  } catch (err) {
    console.warn("[retentionWorker] Rollup P95/max dilewati:", err.message);
    return 0;
  }
}

async function runCleanup(deps = {}) {
  if (isRunning) return { skipped: true };
  isRunning = true;

  const db = deps.prisma || prisma;
  const storage = deps.storage || createScreenshotStorage();
  const now = deps.now || new Date();

  try {
    const policy = await getEffectiveRetentionPolicy(db, deps.env || process.env);
    const logCutoff = new Date(now.getTime() - policy.logRetentionHours * 60 * 60 * 1000);
    const screenshotCutoff = new Date(now.getTime() - policy.screenshotRetentionDays * 24 * 60 * 60 * 1000);

    // 1. Roll up MAX & P95 latency BEFORE purging raw monitoring_logs
    const rolledUpDays = await rollupLatencyPercentiles(db, logCutoff);

    // 2. Purge expired raw monitoring_logs (Screenshot survives due to ON DELETE SET NULL)
    const deletedLogsRes = await db.monitoringLog.deleteMany({
      where: { checkedAt: { lt: logCutoff } },
    });
    const deletedLogs = deletedLogsRes?.count || 0;

    // 3. Auto-cleanup expired Screenshots (DB + physical/remote files)
    const expiredScreenshots = await db.screenshot.findMany({
      where: { createdAt: { lt: screenshotCutoff } },
    });

    let deletedFiles = 0;
    const deletedIds = [];
    for (const ss of expiredScreenshots) {
      const targetStorage =
        deps.storage || createScreenshotStorage({ provider: ss.storageProvider || "local" });
      const key = String(ss.filePath || "").replace(/^\/?screenshots\//, "");
      try {
        if (key) {
          const removed = await targetStorage.delete(key);
          if (removed) deletedFiles += 1;
        }
        deletedIds.push(ss.id);
      } catch (fileErr) {
        console.warn(`[retentionWorker] Gagal hapus file screenshot ${key}:`, fileErr.message);
      }
    }

    let deletedScreenshotRows = 0;
    if (deletedIds.length > 0) {
      const delRes = await db.screenshot.deleteMany({ where: { id: { in: deletedIds } } });
      deletedScreenshotRows = delRes?.count || 0;
    }

    // 4. Orphan disk sweep on local storage for any untracked expired .webp files
    let deletedOrphanFiles = 0;
    if (typeof storage.listExpiredLocalFiles === "function") {
      const expiredFiles = await storage.listExpiredLocalFiles(screenshotCutoff.getTime());
      for (const file of expiredFiles) {
        try {
          const removed = await storage.delete(file.relativeKey);
          if (removed) deletedOrphanFiles += 1;
        } catch (err) {
          console.warn(`[retentionWorker] Gagal hapus orphan ${file.relativeKey}:`, err.message);
        }
      }
    }

    console.log(
      `🧹 [retentionWorker] Selesai (log ${policy.logRetentionHours}j, screenshot ${policy.screenshotRetentionDays}h) — log: ${deletedLogs}, screenshot DB: ${deletedScreenshotRows}, file: ${deletedFiles}, orphan: ${deletedOrphanFiles}.`
    );

    return {
      skipped: false,
      policy,
      rolledUpDays,
      deletedLogs,
      deletedScreenshotRows,
      deletedFiles,
      deletedOrphanFiles,
    };
  } catch (err) {
    console.error("❌ [retentionWorker] Gagal membersihkan data lama:", err.message);
    return { skipped: false, error: err.message };
  } finally {
    isRunning = false;
  }
}

function startRetentionWorker() {
  console.log(`🕒 [retentionWorker] Auto-cleanup log & screenshot (14/30 hari) aktif setiap ${CLEANUP_INTERVAL_MS / 3600000} jam.`);
  runCleanup();
  setInterval(() => runCleanup(), CLEANUP_INTERVAL_MS);
}

module.exports = {
  ALLOWED_SCREENSHOT_RETENTION_DAYS,
  getEffectiveRetentionPolicy,
  rollupLatencyPercentiles,
  startRetentionWorker,
  runCleanup,
};
