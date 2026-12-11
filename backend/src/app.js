const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const roleRoutes = require("./routes/role.routes");
const incidentRoutes = require("./routes/incidentRoutes");
const applicationRoutes = require("./routes/application.routes");
const notificationRoutes = require("./routes/notification.routes");
const screenshotRoutes = require("./routes/screenshot.routes");
const settingsRoutes = require("./routes/settings.routes");
const reportRoutes = require("./routes/report.routes");
const auditRoutes = require("./routes/audit.routes");
const integrationsRoutes = require("./routes/integrations.routes");
const { authenticateToken } = require("./middlewares/auth");
const { assertSafeTargetUrl } = require("./security/urlGuard");

const SCREENSHOTS_ROOT = path.resolve(
  process.env.SCREENSHOTS_DIR || path.join(__dirname, "..", "..", "storage", "screenshots")
);

let globalBrowser = null;
let browserLaunchPromise = null;
let browserIdleTimer = null;
let activeScreenshotJobs = 0;

function scheduleBrowserIdleClose() {
  if (browserIdleTimer) clearTimeout(browserIdleTimer);
  browserIdleTimer = setTimeout(async () => {
    if (activeScreenshotJobs === 0 && globalBrowser) {
      const b = globalBrowser;
      globalBrowser = null;
      await b.close().catch(() => {});
    }
  }, 60_000);
  if (typeof browserIdleTimer.unref === "function") browserIdleTimer.unref();
}

function sanitizeSegment(value, fallback) {
  if (!value) return fallback;
  const cleaned = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (cleaned || fallback).slice(0, 80);
}

function buildCorsOptions(env = process.env) {
  const configured = String(env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed =
    configured.length > 0
      ? configured
      : env.NODE_ENV === "production"
        ? []
        : ["http://localhost:3000", "http://127.0.0.1:3000"];

  return {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowed.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: false,
  };
}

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

  // shortcut: in-memory rate limiter for single-instance free tier; move to shared store if horizontally scaled
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak percobaan login. Coba lagi nanti." },
  });
  const screenshotLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Terlalu banyak permintaan screenshot. Tunggu sebentar." },
  });

  // ==========================================
  // API ROUTES
  // ==========================================
  app.use("/api/auth/login", loginLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/roles", roleRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/incidents", incidentRoutes);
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

      if (activeScreenshotJobs >= 1) {
        return res.status(429).json({ message: "Capture screenshot sedang sibuk, coba sebentar lagi." });
      }

      res.set("Cache-Control", "no-store, no-cache, must-revalidate");
      res.set("Pragma", "no-cache");

      const opdFolder = sanitizeSegment(req.query.opdCode, "misc");
      const fileName = sanitizeSegment(req.query.appName, "aplikasi") + ".webp";
      const targetDir = path.resolve(SCREENSHOTS_ROOT, opdFolder);
      const targetPath = path.resolve(targetDir, fileName);
      if (!targetPath.startsWith(SCREENSHOTS_ROOT + path.sep)) {
        return res.status(400).json({ message: "Path screenshot tidak valid." });
      }

      let context = null;
      activeScreenshotJobs += 1;
      try {
        const { chromium } = require("playwright");
        if (!globalBrowser || !globalBrowser.isConnected()) {
          if (!browserLaunchPromise) {
            browserLaunchPromise = chromium
              .launch({
                headless: true,
                executablePath: process.env.CHROME_EXECUTABLE_PATH || undefined,
                args: ["--no-sandbox", "--disable-dev-shm-usage"],
              })
              .finally(() => {
                browserLaunchPromise = null;
              });
          }
          globalBrowser = await browserLaunchPromise;
        }

        context = await globalBrowser.newContext({
          viewport: { width: 1280, height: 720 },
          ignoreHTTPSErrors: true,
        });
        const page = await context.newPage();
        await page.goto(targetUrl, { timeout: 15000, waitUntil: "domcontentloaded" }).catch(() => null);
        await page.waitForTimeout(1000);

        const pngBuffer = await page.screenshot({ fullPage: false });
        await context.close();
        context = null;

        const webpBuffer = await sharp(pngBuffer).webp({ quality: 70 }).toBuffer();
        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(targetPath, webpBuffer);

        res.set("Content-Type", "image/webp");
        return res.send(webpBuffer);
      } catch (error) {
        console.error("Gagal ambil screenshot:", error.message);
        if (context) await context.close().catch(() => {});
        return res.status(500).json({ message: "Gagal memproses screenshot." });
      } finally {
        activeScreenshotJobs = Math.max(0, activeScreenshotJobs - 1);
        scheduleBrowserIdleClose();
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

module.exports = { createApp, buildCorsOptions, getGlobalBrowser: () => globalBrowser };
