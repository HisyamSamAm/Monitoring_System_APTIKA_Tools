const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

const preload = path.join(__dirname, "../src/shared/db/railway-env.js");

function runWithRailwayEnv(databaseUrl) {
  return spawnSync(process.execPath, ["--require", preload, "-p", "process.env.DATABASE_URL"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: "utf8",
  });
}

test("Railway selects the seeded schema even if the URL specifies public", () => {
  const result = runWithRailwayEnv("postgresql://test:sample@db.example.test:5432/postgres?schema=public&connection_limit=4");

  assert.equal(result.status, 0, result.stderr);
  const url = new URL(result.stdout.trim());
  assert.equal(url.password, "sample");
  assert.equal(url.searchParams.get("schema"), "aptika");
  assert.equal(url.searchParams.get("sslmode"), "require");
  assert.equal(url.searchParams.get("connection_limit"), "4");
});

test("Railway rejects an invalid database URL without printing its value", () => {
  const result = runWithRailwayEnv("invalid-sensitive-value");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL must be a PostgreSQL URL/);
  assert.doesNotMatch(result.stderr, /invalid-sensitive-value/);
});
