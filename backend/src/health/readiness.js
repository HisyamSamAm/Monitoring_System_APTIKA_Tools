const Redis = require("ioredis");

async function pingConfiguredRedis(redisUrl) {
  const target = new URL(redisUrl);
  if (!["redis:", "rediss:"].includes(target.protocol) || !target.hostname) {
    throw new Error("REDIS_URL must be a Redis TCP URL");
  }

  const client = new Redis(redisUrl, {
    lazyConnect: true,
    connectTimeout: 3000,
    commandTimeout: 3000,
    retryStrategy: () => null,
  });
  client.on("error", () => {});

  try {
    return await client.ping();
  } finally {
    client.disconnect();
  }
}

function createReadinessCheck({ prisma, redis, redisUrl }) {
  return async function checkReadiness() {
    const [databaseResult, redisResult] = await Promise.allSettled([
      Promise.resolve().then(() => prisma.$queryRawUnsafe("SELECT 1")),
      Promise.resolve().then(() => redis ? redis.ping() : pingConfiguredRedis(redisUrl)),
    ]);

    return {
      database: databaseResult.status === "fulfilled" ? "ok" : "error",
      redis: redisResult.status === "fulfilled" && redisResult.value === "PONG"
        ? "ok"
        : "error",
    };
  };
}

module.exports = { createReadinessCheck };
