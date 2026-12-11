require("dotenv").config();
const { createApp } = require("../src/app");
const prisma = require("../src/db/prisma");
const { createReadinessCheck } = require("../src/health/readiness");

const app = createApp({
  readiness: createReadinessCheck({ prisma }),
  screenshotsEnabled: false,
  startWorkers: false,
});

module.exports = app;
