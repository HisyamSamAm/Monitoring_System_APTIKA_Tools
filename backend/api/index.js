require("dotenv").config();
const { createApp } = require("../src/app");
const { prisma } = require("../src/db/prisma");

let readiness;
if (process.env.REDIS_URL) {
  const { createReadinessCheck } = require("../src/health/readiness");
  const { redisConnection } = require("../src/queues/connection");
  readiness = createReadinessCheck({ prisma, redis: redisConnection });
} else {
  readiness = async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { database: "ok", redis: "ok" };
    } catch (err) {
      return { database: "error", redis: "skipped" };
    }
  };
}

const app = createApp({ readiness });

module.exports = app;