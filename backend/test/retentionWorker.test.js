const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const jwt = require("jsonwebtoken");

process.env.VERCEL = "1";

const { createScreenshotStorage } = require("../src/shared/storage/screenshotStorage");
const { runCleanup, ALLOWED_SCREENSHOT_RETENTION_DAYS } = require("../workers/retentionWorker");
const { createApp } = require("../src/app");
const prisma = require("../src/shared/db/prisma");

const TEST_SECRET = "test-jwt-secret-must-be-long-enough-32-chars";

test("retentionWorker deletes expired screenshots (14d / 30d) from both disk and DB, sweeps orphan files, and runs P95 rollup before log purge", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aptika-ret-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const storage = createScreenshotStorage({ provider: "local", screenshotsDir: dir });
  const now = new Date("2026-12-11T12:00:00Z");
  const dayMs = 86_400_000;

  // Create physical files: 15d old (tracked), 13d old (tracked), 20d old (orphan)
  await storage.save("disdik/old-15d.webp", Buffer.from("old"));
  await storage.save("disdik/fresh-13d.webp", Buffer.from("fresh"));
  await storage.save("disdik/orphan-20d.webp", Buffer.from("orphan"));
  const orphanFull = path.join(dir, "disdik", "orphan-20d.webp");
  const twentyDaysAgo = new Date(now.getTime() - 20 * dayMs);
  fs.utimesSync(orphanFull, twentyDaysAgo, twentyDaysAgo);

  const callOrder = [];
  const screenshotRows = [
    { id: 1n, applicationId: 1, filePath: "disdik/old-15d.webp", storageProvider: "local", createdAt: new Date(now.getTime() - 15 * dayMs) },
    { id: 2n, applicationId: 1, filePath: "disdik/fresh-13d.webp", storageProvider: "local", createdAt: new Date(now.getTime() - 13 * dayMs) },
  ];

  const fakePrisma = {
    systemSetting: {
      findMany: async () => [
        { key: "screenshot_retention_days", value: "14" },
        { key: "log_retention_hours", value: "72" },
      ],
    },
    $executeRawUnsafe: async () => {
      callOrder.push("rollup");
      return 3;
    },
    monitoringLog: {
      deleteMany: async () => {
        callOrder.push("deleteLogs");
        return { count: 42 };
      },
    },
    screenshot: {
      findMany: async ({ where }) => screenshotRows.filter((r) => r.createdAt < where.createdAt.lt),
      deleteMany: async ({ where }) => {
        const ids = new Set(where.id.in);
        const before = screenshotRows.length;
        for (let i = screenshotRows.length - 1; i >= 0; i--) {
          if (ids.has(screenshotRows[i].id)) screenshotRows.splice(i, 1);
        }
        return { count: before - screenshotRows.length };
      },
    },
  };

  assert.deepEqual(ALLOWED_SCREENSHOT_RETENTION_DAYS, [14, 30]);
  const res = await runCleanup({ prisma: fakePrisma, storage, now });

  assert.deepEqual(callOrder, ["rollup", "deleteLogs"]); // rollup MUST precede raw log deletion
  assert.equal(res.deletedLogs, 42);
  assert.equal(res.deletedScreenshotRows, 1);
  assert.equal(res.deletedFiles, 1);
  assert.equal(res.deletedOrphanFiles, 1);
  assert.equal(fs.existsSync(path.join(dir, "disdik", "old-15d.webp")), false);
  assert.equal(fs.existsSync(path.join(dir, "disdik", "orphan-20d.webp")), false);
  assert.equal(fs.existsSync(path.join(dir, "disdik", "fresh-13d.webp")), true);
  assert.equal(screenshotRows.length, 1);
});

test("GET/PUT /api/settings/retention enforces super_admin and allows only 14 or 30 days for screenshot auto-cleanup", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = TEST_SECRET;
  t.after(() => { process.env.JWT_SECRET = prevSecret; });

  const store = new Map([
    ["screenshot_retention_days", "14"],
    ["log_retention_hours", "72"],
    ["default_interval_seconds", "300"],
    ["default_sla_target", "99.50"],
  ]);
  const prevDesc = Object.getOwnPropertyDescriptor(prisma, "systemSetting");
  Object.defineProperty(prisma, "systemSetting", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: {
      findMany: async () => Array.from(store, ([key, value]) => ({ key, value })),
      upsert: async ({ where, update, create }) => {
        store.set(where.key, update.value ?? create.value);
        return { key: where.key, value: store.get(where.key) };
      },
    },
  });
  t.after(() => {
    if (prevDesc) Object.defineProperty(prisma, "systemSetting", prevDesc);
    else delete prisma.systemSetting;
  });

  const app = createApp({ startWorkers: false });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  t.after(() => new Promise((r) => server.close(r)));

  const adminToken = jwt.sign({ id: 1, roleKey: "super_admin" }, TEST_SECRET, { algorithm: "HS256" });
  const opToken = jwt.sign({ id: 2, roleKey: "operator" }, TEST_SECRET, { algorithm: "HS256" });

  // Operator rejected on PUT
  const forbidden = await fetch(`http://127.0.0.1:${port}/api/settings/retention`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${opToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ screenshotRetentionDays: 30 }),
  });
  assert.equal(forbidden.status, 403);

  // Invalid days (7) rejected with 400
  const bad = await fetch(`http://127.0.0.1:${port}/api/settings/retention`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ screenshotRetentionDays: 7 }),
  });
  assert.equal(bad.status, 400);

  // Valid 30 days saved
  const ok = await fetch(`http://127.0.0.1:${port}/api/settings/retention`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ screenshotRetentionDays: 30, logRetentionHours: 48 }),
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.screenshotRetentionDays, 30);
  assert.equal(body.logRetentionHours, 48);
});
