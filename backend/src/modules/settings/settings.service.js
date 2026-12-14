const prisma = require("../../shared/db/prisma");
const {
  ALLOWED_SCREENSHOT_RETENTION_DAYS,
  DEFAULT_SCREENSHOT_RETENTION_DAYS,
  DEFAULT_LOG_RETENTION_HOURS,
  DEFAULT_INTERVAL_SECONDS,
  DEFAULT_SLA_TARGET,
} = require("../../config/constants");
const { recordAuditLog } = require("../audit/audit.service");

function makeBadRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

async function getSettings(db = prisma, env = process.env) {
  let map = new Map();
  try {
    if (db?.systemSetting && typeof db.systemSetting.findMany === "function") {
      const rows = await db.systemSetting.findMany();
      map = new Map(rows.map((r) => [r.key, r.value]));
    }
  } catch {
    // Fallback cleanly to env/constants when system_settings table is unavailable
  }

  const rawDays = Number.parseInt(
    map.get("screenshot_retention_days") || env.SCREENSHOT_RETENTION_DAYS || String(DEFAULT_SCREENSHOT_RETENTION_DAYS),
    10
  );
  const screenshotRetentionDays = ALLOWED_SCREENSHOT_RETENTION_DAYS.includes(rawDays)
    ? rawDays
    : DEFAULT_SCREENSHOT_RETENTION_DAYS;

  const rawHours = Number.parseInt(
    map.get("log_retention_hours") || env.LOG_RETENTION_HOURS || String(DEFAULT_LOG_RETENTION_HOURS),
    10
  );
  const logRetentionHours =
    Number.isInteger(rawHours) && rawHours >= 12 && rawHours <= 720
      ? rawHours
      : DEFAULT_LOG_RETENTION_HOURS;

  const rawInterval = Number.parseInt(
    map.get("default_interval_seconds") || String(DEFAULT_INTERVAL_SECONDS),
    10
  );
  const defaultIntervalSeconds =
    Number.isInteger(rawInterval) && rawInterval >= 30 && rawInterval <= 86400
      ? rawInterval
      : DEFAULT_INTERVAL_SECONDS;

  const rawSla = Number.parseFloat(map.get("default_sla_target") || String(DEFAULT_SLA_TARGET));
  const defaultSlaTarget =
    Number.isFinite(rawSla) && rawSla >= 90 && rawSla <= 100
      ? Number(rawSla.toFixed(2))
      : DEFAULT_SLA_TARGET;

  return {
    screenshotRetentionDays,
    logRetentionHours,
    defaultIntervalSeconds,
    defaultSlaTarget,
  };
}

async function updateSettings(payload = {}, userId = null, db = prisma) {
  const updates = [];

  if (payload?.screenshotRetentionDays !== undefined) {
    const days = Number(payload.screenshotRetentionDays);
    if (!ALLOWED_SCREENSHOT_RETENTION_DAYS.includes(days)) {
      throw makeBadRequest(
        "Kebijakan auto-cleanup screenshot hanya menerima 14 (2 minggu) atau 30 (1 bulan) hari."
      );
    }
    updates.push(["screenshot_retention_days", String(days)]);
  }

  if (payload?.logRetentionHours !== undefined) {
    const hours = Number(payload.logRetentionHours);
    if (!Number.isInteger(hours) || hours < 12 || hours > 720) {
      throw makeBadRequest("Retensi log mentah (logRetentionHours) harus antara 12 hingga 720 jam.");
    }
    updates.push(["log_retention_hours", String(hours)]);
  }

  if (payload?.defaultIntervalSeconds !== undefined) {
    const secs = Number(payload.defaultIntervalSeconds);
    if (!Number.isInteger(secs) || secs < 30 || secs > 86400) {
      throw makeBadRequest("Default interval pengecekan harus antara 30 hingga 86400 detik.");
    }
    updates.push(["default_interval_seconds", String(secs)]);
  }

  if (payload?.defaultSlaTarget !== undefined) {
    const sla = Number(payload.defaultSlaTarget);
    if (!Number.isFinite(sla) || sla < 90 || sla > 100) {
      throw makeBadRequest("Default target SLA harus antara 90 hingga 100%.");
    }
    updates.push(["default_sla_target", sla.toFixed(2)]);
  }

  for (const [key, value] of updates) {
    await db.systemSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  const settings = await getSettings(db);
  await recordAuditLog(db, {
    userId,
    action: "UPDATE_RETENTION_SETTINGS",
    target: "SystemSetting",
    details: settings,
  });
  return settings;
}

module.exports = { getSettings, updateSettings };
