require("dotenv").config();

const { createApp, getGlobalBrowser } = require("./app");
const prisma = require("./db/prisma");
const { createReadinessCheck } = require("./health/readiness");
const { startUptimeWorker } = require("../workers/uptimeWorker");
const { startMonitoringWorker, stopMonitoringWorker } = require("../workers/monitoringWorker");
const { startRetentionWorker } = require("../workers/retentionWorker");
const { startSslWorker } = require("../workers/sslWorker");

const port = Number.parseInt(process.env.PORT || "3001", 10);
const screenshotsEnabled = process.env.SCREENSHOTS_ENABLED !== "false";
const app = createApp({
  readiness: createReadinessCheck({ prisma, redisUrl: process.env.REDIS_URL }),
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
    await getGlobalBrowser()?.close();
    if (screenshotsEnabled) await stopMonitoringWorker();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
