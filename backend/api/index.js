require("dotenv").config();
const { createApp } = require("../src/app");
const prisma = require("../src/shared/db/prisma");
const { createReadinessCheck } = require("../src/shared/health/readiness");

const app = createApp({
  readiness: createReadinessCheck({ prisma }),
  screenshotsEnabled: false,
  startWorkers: false,
});

module.exports = app;
