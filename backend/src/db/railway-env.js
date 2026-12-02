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
// Keep each backend process below Supabase's small session pool, including during deploy overlap.
if (!databaseUrl.searchParams.has("connection_limit")) {
  databaseUrl.searchParams.set("connection_limit", "5");
}
process.env.DATABASE_URL = databaseUrl.href;
