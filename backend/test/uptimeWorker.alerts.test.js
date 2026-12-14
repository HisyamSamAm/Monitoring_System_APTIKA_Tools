const assert = require("node:assert/strict");
const test = require("node:test");

const {
  runUptimeCheck,
  runDueChecks,
  isAppDueForCheck,
  computeRollingAverage,
} = require("../workers/uptimeWorker");
const { checkOne: checkSslOne, _resetCooldowns } = require("../workers/sslWorker");
const { createWhatsAppNotifier } = require("../src/shared/notifier/whatsappNotifier");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 2000) {
  const start = Date.now();
  while (Date.now() - start < ms) { if (fn()) return; await sleep(5); }
  throw new Error("waitFor timeout");
}

function makeFakeDb(apps = []) {
  const state = {
    apps: apps.map((a) => ({ ...a })),
    incidents: [],
    notifications: [],
    logs: [],
    summaries: new Map(),
    logDeleteCalled: 0,
    nextIncidentId: 1,
  };

  const db = {
    monitoringNode: { findFirst: async () => ({ id: 1 }), create: async () => ({ id: 1 }) },
    application: {
      findMany: async () => state.apps.map((a) => ({ ...a })),
      update: async ({ where, data }) => {
        const target = state.apps.find((a) => a.id === where.id);
        if (target) Object.assign(target, data);
        return target;
      },
    },
    monitoringLog: {
      create: async ({ data }) => state.logs.push(data),
      deleteMany: async () => { state.logDeleteCalled += 1; return { count: 0 }; },
    },
    uptimeDailySummary: {
      findFirst: async ({ where }) => {
        const key = `${where.applicationId}:${where.date.toISOString()}`;
        return state.summaries.get(key) || null;
      },
      upsert: async ({ where, update, create }) => {
        const key = `${where.applicationId_date.applicationId}:${where.applicationId_date.date.toISOString()}`;
        const prev = state.summaries.get(key);
        const next = prev ? { ...prev, ...update } : { id: state.summaries.size + 1, ...create };
        state.summaries.set(key, next);
        return next;
      },
    },
    incident: {
      findFirst: async ({ where }) =>
        state.incidents.find((i) => i.applicationId === where.applicationId && i.status !== "resolved") ?? null,
      create: async ({ data }) => {
        const row = { id: state.nextIncidentId++, createdAt: new Date(), ...data };
        state.incidents.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = state.incidents.find((i) => i.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    notification: {
      createMany: async ({ data }) => { state.notifications.push(...data); },
    },
  };
  return { db, state };
}

test("isAppDueForCheck honors per-website intervalSeconds and skips MAINTENANCE apps", () => {
  const now = 1_700_000_000_000;
  assert.equal(isAppDueForCheck({ id: 1, url: "https://a.test", isActive: true, intervalSeconds: 30, lastCheckedAt: new Date(now - 35_000) }, now), true);
  assert.equal(isAppDueForCheck({ id: 2, url: "https://b.test", isActive: true, intervalSeconds: 300, lastCheckedAt: new Date(now - 60_000) }, now), false);
  assert.equal(isAppDueForCheck({ id: 3, url: "https://c.test", isActive: true, status: "MAINTENANCE", intervalSeconds: 30 }, now), false);
  assert.equal(isAppDueForCheck({ id: 4, url: "https://d.test", isActive: true, intervalSeconds: 300, lastCheckedAt: null }, now), true);
});

test("computeRollingAverage calculates accurate running average instead of overwriting", () => {
  assert.equal(computeRollingAverage(null, 0, 200), 200);
  assert.equal(computeRollingAverage(200, 1, 400), 300);
  assert.equal(computeRollingAverage(300, 2, 600), 400);
});

test("siklus cek: hanya aplikasi DOWN memicu WA alert, tidak dobel, auto-resolve saat pulih, dan tidak menghapus log 12 jam", async () => {
  const { db, state } = makeFakeDb([
    { id: 1, name: "Sapawarga", url: "https://sapawarga.test", isActive: true, intervalSeconds: 60 },
    { id: 2, name: "Sidebar Jabar", url: "https://sidebar.test", isActive: true, intervalSeconds: 60 },
    { id: 3, name: "Smart Jabar", url: "https://smart.test", isActive: true, intervalSeconds: 60 },
  ]);
  const upApps = new Set(["https://sapawarga.test"]);
  const botCalls = [];
  const notifier = createWhatsAppNotifier({
    prisma: db,
    env: { WA_ALERT_TARGETS: "6281234567890", WA_BOT_URL: "http://bot.test:3005" },
    fetchImpl: async (url, init) => {
      botCalls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200 };
    },
  });
  const validator = async (app) =>
    upApps.has(app.url)
      ? { isUp: true, status: "ONLINE", statusCode: 200, responseTimeMs: 200, isWafProtected: false, reason: "OK" }
      : { isUp: false, status: "OFFLINE", statusCode: null, responseTimeMs: 10000, isWafProtected: false, reason: "Timeout" };

  await runUptimeCheck({ prisma: db, notifier, validateApplicationResponse: validator });
  await waitFor(() => botCalls.length === 1 && state.notifications.length === 2);

  assert.equal(state.incidents.length, 2);
  assert.equal(state.logDeleteCalled, 0); // 12-hour deletion removed!
  assert.match(botCalls[0].body.pesan, /Terdapat 2 aplikasi/);

  // Second check: still down -> no duplicate alert
  await runUptimeCheck({ prisma: db, notifier, validateApplicationResponse: validator });
  await sleep(30);
  assert.equal(botCalls.length, 1);

  // Recovery: Sidebar Jabar comes back ONLINE -> incident auto-resolves!
  upApps.add("https://sidebar.test");
  const rec = await runUptimeCheck({ prisma: db, notifier, validateApplicationResponse: validator });
  assert.equal(rec.autoRecovered, 1);
  const resolved = state.incidents.find((i) => i.applicationId === 2);
  assert.equal(resolved.status, "resolved");
  assert.ok(resolved.resolvedAt instanceof Date);
});

test("burst 150 aplikasi down -> 1 pesan rekap (terpotong 100), 150 insiden & 150 notifikasi, serta overlap lock mencegah eksekusi ganda", async () => {
  const apps = Array.from({ length: 150 }, (_, i) => ({
    id: 100 + i, name: `Mock ${i + 1}`, url: `https://mock-${i + 1}.test`, isActive: true, intervalSeconds: 60,
  }));
  const { db, state } = makeFakeDb(apps);
  const botCalls = [];
  const notifier = createWhatsAppNotifier({
    prisma: db,
    env: { WA_ALERT_TARGETS: "6281234567890", WA_BOT_URL: "http://bot.test:3005" },
    fetchImpl: async (url, init) => {
      botCalls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200 };
    },
  });
  const slowFailValidator = async () => {
    await sleep(2);
    return { isUp: false, status: "OFFLINE", statusCode: 503, responseTimeMs: 50, isWafProtected: false, reason: "HTTP 503" };
  };

  const p1 = runDueChecks({ prisma: db, notifier, validateApplicationResponse: slowFailValidator });
  const p2 = runDueChecks({ prisma: db, notifier, validateApplicationResponse: slowFailValidator });
  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(r1.skipped, false);
  assert.equal(r2.skipped, true);

  await waitFor(() => botCalls.length === 1 && state.notifications.length === 150);
  assert.equal(state.incidents.length, 150);
  assert.match(botCalls[0].body.pesan, /dan 50 aplikasi lainnya/);
});

test("sslWorker enforces 24-hour alert cooldown and ignores invalid cert dates safely", async () => {
  _resetCooldowns();
  const updates = [];
  const db = { application: { update: async (args) => updates.push(args) } };
  const soon = new Date(Date.now() + 5 * 86400000);
  const alerts1 = [];
  const alerts2 = [];

  await checkSslOne(
    { id: 77, name: "SSL Test", url: "https://ssl.jabarprov.go.id" },
    alerts1,
    { prisma: db, checkCertificate: async () => ({ validTo: soon, issuer: "Let's Encrypt", protocol: "TLSv1.3" }) }
  );
  await checkSslOne(
    { id: 77, name: "SSL Test", url: "https://ssl.jabarprov.go.id" },
    alerts2,
    { prisma: db, checkCertificate: async () => ({ validTo: soon, issuer: "Let's Encrypt", protocol: "TLSv1.3" }) }
  );

  assert.equal(alerts1.length, 1);
  assert.equal(alerts2.length, 0); // suppressed by 24h cooldown

  // Invalid Date must not throw getTime error
  await checkSslOne(
    { id: 78, name: "Broken Cert", url: "https://broken.jabarprov.go.id" },
    alerts2,
    { prisma: db, checkCertificate: async () => ({ validTo: undefined, issuer: null, protocol: null }) }
  );
  assert.equal(updates.length, 2);
});
