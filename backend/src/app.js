const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const fs = require("fs");
const path = require("path");
const { buildCorsOptions } = require("./config/env");
const { createLoginLimiter, createScreenshotLimiter } = require("./shared/middlewares/rateLimiter");
const { sanitizeSegment } = require("./shared/utils/sanitize");
const chromiumPool = require("./shared/browser/chromiumPool");
const authRoutes = require("./modules/auth/auth.routes");
const userRoutes = require("./modules/users/users.routes");
const roleRoutes = require("./modules/users/roles.routes");
const departmentsRoutes = require("./modules/departments/departments.routes");
const statusEventsRoutes = require("./modules/status-events/statusEvents.routes");
const applicationRoutes = require("./modules/applications/applications.routes");
const notificationRoutes = require("./modules/notifications/notifications.routes");
const screenshotRoutes = require("./routes/screenshot.routes");
const settingsRoutes = require("./modules/settings/settings.routes");
const reportRoutes = require("./modules/reports/reports.routes");
const auditRoutes = require("./modules/audit/audit.routes");
const integrationsRoutes = require("./routes/integrations.routes");
const { authenticateToken } = require("./shared/middlewares/auth");
const { assertSafeTargetUrl } = require("./shared/security/urlGuard");

const SCREENSHOTS_ROOT = path.resolve(
  process.env.SCREENSHOTS_DIR || path.join(__dirname, "..", "..", "storage", "screenshots")
);

function createApp({
  readiness = async () => ({ database: "error" }),
  screenshotsEnabled = true,
  startWorkers = !process.env.VERCEL,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Jalankan background workers hanya jika diminta (default mati di Vercel/test)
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

  const loginLimiter = createLoginLimiter();
  const screenshotLimiter = createScreenshotLimiter();

  // ==========================================
  // API ROUTES
  // ==========================================
  app.use("/api/auth/login", loginLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/roles", roleRoutes);
  app.use("/api/departments", departmentsRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/incidents", statusEventsRoutes);
  app.use("/api/status-events", statusEventsRoutes);
  app.use("/api/screenshots", screenshotRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/audit-logs", auditRoutes);
  app.use("/api/integrations", integrationsRoutes);

  // ==========================================
  // ENDPOINT REAL-TIME SCREENSHOT PLAYWRIGHT (PROTECTED)
  // ==========================================
  app.get("/api/screenshot", async (req, res, next) => {
    if (!screenshotsEnabled) return next();
    return screenshotLimiter(req, res, () => authenticateToken(req, res, async () => {
      const targetUrl = req.query.url;
      if (!targetUrl) return res.status(400).json({ message: "Parameter url diperlukan." });

      try {
        await assertSafeTargetUrl(targetUrl, { resolveDns: true });
      } catch (err) {
        return res.status(400).json({ message: err.message });
      }

      res.set("Cache-Control", "no-store, no-cache, must-revalidate");
      res.set("Pragma", "no-cache");

      const opdFolder = sanitizeSegment(req.query.opdCode, "misc", 80);
      const fileName = sanitizeSegment(req.query.appName, "aplikasi", 80) + ".webp";
      const targetDir = path.resolve(SCREENSHOTS_ROOT, opdFolder);
      const targetPath = path.resolve(targetDir, fileName);
      if (!targetPath.startsWith(SCREENSHOTS_ROOT + path.sep)) {
        return res.status(400).json({ message: "Path screenshot tidak valid." });
      }

      try {
        const webpBuffer = await chromiumPool.captureUrl(targetUrl, { failFastIfBusy: true });
        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(targetPath, webpBuffer);

        res.set("Content-Type", "image/webp");
        return res.send(webpBuffer);
      } catch (error) {
        if (error?.code === "BUSY") {
          return res.status(429).json({ message: error.message });
        }
        console.error("Gagal ambil screenshot:", error.message);
        return res.status(500).json({ message: "Gagal memproses screenshot." });
      }
    }));
  });

  // ==========================================
  // HEALTH CHECK ENDPOINTS (PUBLIC)
  // ==========================================
  app.get("/api/health/live", (_request, response) => {
    response.status(200).json({
      service: "monitoring-api",
      status: "ok",
    });
  });

  app.get("/api/health/ready", async (_request, response) => {
    const dependencies = await readiness();
    const isReady = dependencies.database === "ok";

    response.status(isReady ? 200 : 503).json({
      dependencies,
      status: isReady ? "ok" : "error",
    });
  });

  // 404 Handler
  app.use((_request, response) => {
    response.status(404).json({
      error: "not_found",
      message: "Route tidak ditemukan.",
    });
  });

  // Centralized Error Handler (never leaks raw Prisma/stack details)
  app.use((err, _request, response, _next) => {
    console.error("[API ERROR]", err?.message || err);
    if (err?.type === "entity.parse.failed") {
      return response.status(400).json({ error: "bad_json", message: "Format JSON tidak valid." });
    }
    return response.status(err?.status || 500).json({
      error: "internal_error",
      message: "Terjadi kesalahan internal server.",
    });
  });

  return app;
}

module.exports = { createApp, buildCorsOptions };
