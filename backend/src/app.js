const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { buildCorsOptions } = require("./config/env");
const { createLoginLimiter } = require("./shared/middlewares/rateLimiter");

const authRoutes = require("./modules/auth/auth.routes");
const userRoutes = require("./modules/users/users.routes");
const roleRoutes = require("./modules/users/roles.routes");
const departmentsRoutes = require("./modules/departments/departments.routes");
const applicationRoutes = require("./modules/applications/applications.routes");
const statusEventsRoutes = require("./modules/status-events/statusEvents.routes");
const notificationRoutes = require("./modules/notifications/notifications.routes");
const settingsRoutes = require("./modules/settings/settings.routes");
const reportRoutes = require("./modules/reports/reports.routes");
const auditRoutes = require("./modules/audit/audit.routes");
const integrationsRoutes = require("./modules/integrations/integrations.routes");
const { createScreenshotsRouter } = require("./modules/screenshots/screenshots.routes");

function createApp({
  readiness = async () => ({ database: "error" }),
  screenshotsEnabled = true,
  startWorkers = !process.env.VERCEL,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  if (startWorkers && !global._workersStarted) {
    global._workersStarted = true;
    try {
      const { startSslWorker } = require("../workers/sslWorker");
      const { startUptimeWorker } = require("../workers/uptimeWorker");
      startSslWorker();
      startUptimeWorker();
      console.log("🚀 Background workers (SSL & Uptime) berhasil diinisialisasi.");
    } catch (err) {
      console.error("❌ Gagal memulai background workers:", err.message);
    }
  }

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors(buildCorsOptions(process.env)));
  app.use(express.json({ limit: "256kb" }));

  app.use("/api/auth/login", createLoginLimiter());
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/roles", roleRoutes);
  app.use("/api/departments", departmentsRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/incidents", statusEventsRoutes);
  app.use("/api/status-events", statusEventsRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/audit-logs", auditRoutes);
  app.use("/api/integrations", integrationsRoutes);
  app.use("/api", createScreenshotsRouter({ screenshotsEnabled }));

  app.get("/api/health/live", (_req, res) => {
    res.status(200).json({ service: "monitoring-api", status: "ok" });
  });

  app.get("/api/health/ready", async (_req, res) => {
    const dependencies = await readiness();
    const isReady = dependencies.database === "ok";
    res.status(isReady ? 200 : 503).json({ dependencies, status: isReady ? "ok" : "error" });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "not_found", message: "Route tidak ditemukan." });
  });

  app.use((err, _req, res, _next) => {
    console.error("[API ERROR]", err?.message || err);
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "bad_json", message: "Format JSON tidak valid." });
    }
    return res.status(err?.status || 500).json({
      error: "internal_error",
      message: "Terjadi kesalahan internal server.",
    });
  });

  return app;
}

module.exports = { createApp, buildCorsOptions };
