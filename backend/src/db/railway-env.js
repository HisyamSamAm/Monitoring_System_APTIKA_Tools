let databaseUrl;
try {
  databaseUrl = new URL(process.env.DATABASE_URL);
} catch {
  throw new Error("DATABASE_URL must be a PostgreSQL URL");
}

if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol) || !databaseUrl.hostname) {
  throw new Error("DATABASE_URL must be a PostgreSQL URL");
}

// Apply the same schema to the Prisma CLI and all backend Prisma clients.
databaseUrl.searchParams.set("schema", "aptika");
if (!databaseUrl.searchParams.has("sslmode")) {
  databaseUrl.searchParams.set("sslmode", "require");
}
process.env.DATABASE_URL = databaseUrl.href;
