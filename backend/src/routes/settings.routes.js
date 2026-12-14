const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");
const { ALLOWED_SCREENSHOT_RETENTION_DAYS } = require("../../workers/retentionWorker");
const { recordAuditLog } = require("./audit.routes");

async function readSettingsMap() {
  const rows = await prisma.systemSetting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    screenshotRetentionDays: Number.parseInt(
      map.get("screenshot_retention_days") || process.env.SCREENSHOT_RETENTION_DAYS || "14",
      10
    ),
    logRetentionHours: Number.parseInt(
      map.get("log_retention_hours") || process.env.LOG_RETENTION_HOURS || "72",
      10
    ),
    defaultIntervalSeconds: Number.parseInt(map.get("default_interval_seconds") || "300", 10),
    defaultSlaTarget: Number.parseFloat(map.get("default_sla_target") || "99.50"),
  };
}

router.get("/retention", authenticateToken, async (_req, res, next) => {
  try {
    const settings = await readSettingsMap();
    return res.json(settings);
  } catch (err) {
    return next(err);
  }
});

router.put(
  "/retention",
  authenticateToken,
  authorizeRoles("super_admin"),
  async (req, res, next) => {
    try {
      const updates = [];

      if (req.body?.screenshotRetentionDays !== undefined) {
        const days = Number(req.body.screenshotRetentionDays);
        if (!ALLOWED_SCREENSHOT_RETENTION_DAYS.includes(days)) {
          return res.status(400).json({
            message: "Kebijakan auto-cleanup screenshot hanya menerima 14 (2 minggu) atau 30 (1 bulan) hari.",
          });
        }
        updates.push(["screenshot_retention_days", String(days)]);
      }

      if (req.body?.logRetentionHours !== undefined) {
        const hours = Number(req.body.logRetentionHours);
        if (!Number.isInteger(hours) || hours < 12 || hours > 720) {
          return res.status(400).json({
            message: "Retensi log mentah (logRetentionHours) harus antara 12 hingga 720 jam.",
          });
        }
        updates.push(["log_retention_hours", String(hours)]);
      }

      if (req.body?.defaultIntervalSeconds !== undefined) {
        const secs = Number(req.body.defaultIntervalSeconds);
        if (!Number.isInteger(secs) || secs < 30 || secs > 86400) {
          return res.status(400).json({
            message: "Default interval pengecekan harus antara 30 hingga 86400 detik.",
          });
        }
        updates.push(["default_interval_seconds", String(secs)]);
      }

      if (req.body?.defaultSlaTarget !== undefined) {
        const sla = Number(req.body.defaultSlaTarget);
        if (!Number.isFinite(sla) || sla < 90 || sla > 100) {
          return res.status(400).json({
            message: "Default target SLA harus antara 90 hingga 100%.",
          });
        }
        updates.push(["default_sla_target", sla.toFixed(2)]);
      }

      for (const [key, value] of updates) {
        await prisma.systemSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        });
      }

      const settings = await readSettingsMap();
      await recordAuditLog(prisma, {
        userId: req.user?.id,
        action: "UPDATE_RETENTION_SETTINGS",
        target: "SystemSetting",
        details: settings,
      });
      return res.json(settings);
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
