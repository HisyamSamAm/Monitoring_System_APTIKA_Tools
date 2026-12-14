const prisma = require("../src/shared/db/prisma");
const { validateApplicationResponse } = require("../src/shared/checker/httpValidator");
const { createWhatsAppNotifier } = require("../src/shared/notifier/whatsappNotifier");

const notifier = createWhatsAppNotifier({ prisma });

const NODE_NAME = "Monitor Utama APTIKA";
const TICK_INTERVAL_MS = 5_000;
const DEFAULT_CONCURRENCY = Number.parseInt(process.env.CHECK_CONCURRENCY || "25", 10) || 25;

let cachedNodeId = null;
let isTickRunning = false;
let tickHandle = null;

function isAppDueForCheck(app, nowMs = Date.now()) {
  if (!app || app.isActive === false || !app.url) return false;
  if (String(app.status || "").toUpperCase() === "MAINTENANCE") return false;
  if (!app.lastCheckedAt) return true;
  const intervalMs = Math.max(30, Number(app.intervalSeconds || 300)) * 1000;
  const lastMs = new Date(app.lastCheckedAt).getTime();
  if (Number.isNaN(lastMs)) return true;
  return nowMs - lastMs >= intervalMs;
}

function computeWibDateBucket(now = new Date()) {
  // Shift to Asia/Jakarta (UTC+7) so daily SLA summaries align with WIB midnight
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
}

function computeRollingAverage(prevAvg, prevCount, nextValue) {
  const safeNext = Number(nextValue) || 0;
  const safeCount = Math.max(0, Number(prevCount) || 0);
  if (safeCount === 0 || prevAvg == null) return Math.round(safeNext);
  return Math.round((Number(prevAvg) * safeCount + safeNext) / (safeCount + 1));
}

function formatDurationMinutes(startedAt, endedAt) {
  const diffMs = Math.max(0, endedAt.getTime() - startedAt.getTime());
  const mins = Math.max(1, Math.round(diffMs / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
  }
  return `${mins} mnt`;
}

async function getMonitoringNodeId(db = prisma) {
  if (cachedNodeId) return cachedNodeId;
  let node = await db.monitoringNode.findFirst({ where: { name: NODE_NAME } });
  if (!node) {
    node = await db.monitoringNode.findFirst();
  }
  if (!node) {
    node = await db.monitoringNode.create({
      data: { name: NODE_NAME, isActive: true, location: "Lokal / Cloud" },
    });
  }
  cachedNodeId = node.id;
  return cachedNodeId;
}

async function runWithConcurrency(items, concurrency, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (item !== undefined) await fn(item);
    }
  });
  await Promise.all(workers);
}

async function checkOneApp(app, monitoringNodeId, state, deps = {}) {
  const db = deps.prisma || prisma;
  const validator = deps.validateApplicationResponse || validateApplicationResponse;
  const onOutageCapture = deps.captureSingleApp;
  const now = deps.now ? deps.now() : new Date();

  const result = await validator(app);
  const { isUp, status: appStatus, statusCode, responseTimeMs, isWafProtected, reason } = result;

  try {
    await db.monitoringLog.create({
      data: {
        applicationId: app.id,
        monitoringNodeId,
        statusCode,
        responseTimeMs,
        isUp,
        errorMessage: isUp ? null : reason,
        checkedAt: now,
      },
    });

    await db.application.update({
      where: { id: app.id },
      data: {
        status: appStatus,
        lastCheckedAt: now,
        lastLatencyMs: responseTimeMs,
        lastStatusCode: statusCode,
        lastCheckReason: reason,
        isWafProtected: Boolean(isWafProtected),
      },
    });

    const todayBucket = computeWibDateBucket(now);
    const existingSummary = await db.uptimeDailySummary.findFirst({
      where: { applicationId: app.id, date: todayBucket },
    });

    if (existingSummary) {
      const newTotalChecks = existingSummary.totalChecks + 1;
      const newSuccessfulChecks = existingSummary.successfulChecks + (isUp ? 1 : 0);
      const newUptimePercentage = Number(((newSuccessfulChecks / newTotalChecks) * 100).toFixed(2));
      const newAvg = isUp
        ? computeRollingAverage(existingSummary.avgResponseMs, existingSummary.successfulChecks, responseTimeMs)
        : existingSummary.avgResponseMs;
      const newMax =
        existingSummary.maxResponseMs == null
          ? responseTimeMs
          : Math.max(existingSummary.maxResponseMs, responseTimeMs);

      await db.uptimeDailySummary.upsert({
        where: { applicationId_date: { applicationId: app.id, date: todayBucket } },
        update: {
          totalChecks: newTotalChecks,
          successfulChecks: newSuccessfulChecks,
          uptimePercentage: newUptimePercentage,
          avgResponseMs: newAvg,
          maxResponseMs: newMax,
        },
        create: {
          applicationId: app.id,
          date: todayBucket,
          totalChecks: newTotalChecks,
          successfulChecks: newSuccessfulChecks,
          uptimePercentage: newUptimePercentage,
          avgResponseMs: newAvg,
          maxResponseMs: newMax,
        },
      });
    } else {
      await db.uptimeDailySummary.upsert({
        where: { applicationId_date: { applicationId: app.id, date: todayBucket } },
        update: {
          totalChecks: { increment: 1 },
          successfulChecks: { increment: isUp ? 1 : 0 },
        },
        create: {
          applicationId: app.id,
          date: todayBucket,
          totalChecks: 1,
          successfulChecks: isUp ? 1 : 0,
          uptimePercentage: isUp ? 100.0 : 0.0,
          avgResponseMs: responseTimeMs,
          maxResponseMs: responseTimeMs,
        },
      });
    }

    const activeIncident = await db.incident.findFirst({
      where: { applicationId: app.id, status: { not: "resolved" } },
    });

    if (!isUp) {
      if (!activeIncident) {
        const detectedAt = now.getTime();
        const nowStr = now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) + " WIB";
        const incident = await db.incident.create({
          data: {
            applicationId: app.id,
            opdName: app.department?.name || null,
            severity: "CRITICAL",
            status: "open",
            startedAt: now.toISOString(),
            duration: "Berlangsung",
            cause: `Layanan ${app.name} terdeteksi Non-Aktif (${reason}).`,
            timeline: [{ time: nowStr, note: `Status berubah menjadi Non-Aktif: ${reason}` }],
          },
        });
        state.newIncidents.push({
          incidentId: incident.id,
          app: { id: app.id, name: app.name, url: app.url },
          detectedAt,
          targets: app.waTarget || app.picPhone || null,
        });

        // Event-driven outage screenshot (non-blocking)
        if (typeof onOutageCapture === "function" && process.env.SCREENSHOTS_ENABLED !== "false") {
          Promise.resolve(onOutageCapture(app)).catch((err) =>
            console.warn(`[uptimeWorker] Screenshot gagal untuk ${app.name}:`, err.message)
          );
        }
      }
    } else if (activeIncident && !activeIncident.isSuppressed) {
      // Auto-recovery: close open Non-Aktif record automatically when service responds normally
      const nowStr = now.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) + " WIB";
      const timeline = Array.isArray(activeIncident.timeline) ? [...activeIncident.timeline] : [];
      timeline.push({
        time: nowStr,
        note: `Layanan terdeteksi kembali Aktif secara otomatis (${reason}).`,
      });
      await db.incident.update({
        where: { id: activeIncident.id },
        data: {
          status: "resolved",
          resolvedAt: now,
          duration: formatDurationMinutes(new Date(activeIncident.createdAt || now), now),
          timeline,
        },
      });
      state.autoRecovered += 1;
    }
  } catch (dbError) {
    console.error(`❌ Gagal simpan hasil cek untuk ${app.name}:`, dbError.message);
  }
}

async function runDueChecks(deps = {}) {
  if (isTickRunning) {
    return { skipped: true, checked: 0, newlyInactive: 0, autoRecovered: 0 };
  }

  isTickRunning = true;
  const db = deps.prisma || prisma;
  const activeNotifier = deps.notifier || notifier;
  const now = deps.now ? deps.now() : new Date();
  const forceAll = Boolean(deps.forceAll);
  const concurrency = Number(deps.concurrency || DEFAULT_CONCURRENCY);

  try {
    const monitoringNodeId = await getMonitoringNodeId(db);
    const apps = await db.application.findMany({
      where: { isActive: true },
      include: { department: true },
    });

    const dueApps = forceAll
      ? apps.filter((a) => a.url && String(a.status || "").toUpperCase() !== "MAINTENANCE")
      : apps.filter((a) => isAppDueForCheck(a, now.getTime()));

    if (dueApps.length === 0) {
      return { skipped: false, checked: 0, newlyInactive: 0, autoRecovered: 0 };
    }

    const state = { newIncidents: [], autoRecovered: 0 };
    await runWithConcurrency(dueApps, concurrency, (app) =>
      checkOneApp(app, monitoringNodeId, state, deps)
    );

    if (state.newIncidents.length > 0) {
      activeNotifier
        .notifyNewIncidents(state.newIncidents)
        .then((res) => {
          if (!res?.skipped) {
            console.log(
              `📲 [WA] Alert Non-Aktif diproses (sent: ${res.sent}, queued: ${res.queued}, failed: ${res.failed})`
            );
          }
        })
        .catch((err) => console.error("[WA] Notifier error:", err.message));
    }

    return {
      skipped: false,
      checked: dueApps.length,
      newlyInactive: state.newIncidents.length,
      autoRecovered: state.autoRecovered,
    };
  } catch (err) {
    console.error("❌ Gagal menjalankan worker uptime:", err.message);
    return { skipped: false, checked: 0, newlyInactive: 0, autoRecovered: 0, error: err.message };
  } finally {
    isTickRunning = false;
  }
}

// Backwards-compatible alias for tests/manual execution
async function runUptimeCheck(deps = {}) {
  return runDueChecks({ forceAll: true, ...deps });
}

function startUptimeWorker() {
  let captureSingleApp = null;
  try {
    ({ captureSingleApp } = require("./monitoringWorker"));
  } catch {
    captureSingleApp = null;
  }

  console.log(`🕒 [uptimeWorker] Due-based scheduler aktif (tick ${TICK_INTERVAL_MS / 1000}d, concurrency ${DEFAULT_CONCURRENCY}).`);
  runDueChecks({ captureSingleApp });
  tickHandle = setInterval(() => runDueChecks({ captureSingleApp }), TICK_INTERVAL_MS);
}

function stopUptimeWorker() {
  if (tickHandle) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
}

module.exports = {
  startUptimeWorker,
  stopUptimeWorker,
  runDueChecks,
  runUptimeCheck,
  isAppDueForCheck,
  computeWibDateBucket,
  computeRollingAverage,
};
