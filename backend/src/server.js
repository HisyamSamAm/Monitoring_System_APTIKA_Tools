require("dotenv").config();

const { createApp } = require("./app");
const prisma = require("./shared/db/prisma");
const { createReadinessCheck } = require("./shared/health/readiness");
const { closeBrowserNow } = require("./shared/browser/chromiumPool");
const { startUptimeWorker } = require("../workers/uptimeWorker");
const { startMonitoringWorker, stopMonitoringWorker } = require("../workers/monitoringWorker");
const { startRetentionWorker } = require("../workers/retentionWorker");
const { startSslWorker } = require("../workers/sslWorker");

// shortcut: in-process scheduler & rate limiter for single-instance free tier; revisit if horizontal multi-node worker scaling >2,000 targets is needed
const port = Number.parseInt(process.env.PORT || "3001", 10);
const screenshotsEnabled = process.env.SCREENSHOTS_ENABLED !== "false";
const app = createApp({
  readiness: createReadinessCheck({ prisma }),
  screenshotsEnabled,
  startWorkers: false,
});

const server = app.listen(port, () => {
  console.log("Monitoring API berjalan pada port " + port);

  startUptimeWorker();
  startSslWorker();
  startRetentionWorker();
  if (screenshotsEnabled) startMonitoringWorker();
});

async function shutdown(signal) {
  console.log("Menerima " + signal + "; menghentikan Monitoring API.");
  server.close(async () => {
    await closeBrowserNow();
    if (screenshotsEnabled) await stopMonitoringWorker();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
