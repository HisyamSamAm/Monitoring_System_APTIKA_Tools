function createReadinessCheck({ prisma }) {
  return async function checkReadiness() {
    const [databaseResult] = await Promise.allSettled([
      Promise.resolve().then(() => prisma.$queryRawUnsafe("SELECT 1")),
    ]);

    return {
      database: databaseResult.status === "fulfilled" ? "ok" : "error",
    };
  };
}

module.exports = { createReadinessCheck };
