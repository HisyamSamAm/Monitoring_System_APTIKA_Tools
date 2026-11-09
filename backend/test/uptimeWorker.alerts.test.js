// Integrasi: runUptimeCheck() asli dengan Prisma & axios di-stub (tanpa DB/Redis/jaringan).
const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 2000) {
  const start = Date.now();
  while (Date.now() - start < ms) { if (fn()) return; await sleep(5); }
  throw new Error("waitFor timeout");
}

// ---- state & stub
const db = { apps: [], incidents: [], notifications: [], logs: [], nextIncidentId: 1 };
const upApps = new Set();

class FakePrisma {
  constructor() {
    this.monitoringNode = { findFirst: async () => ({ id: 1 }), create: async () => ({ id: 1 }) };
    this.application = {
      findMany: async () => db.apps.map((a) => ({ ...a })),
      update: async ({ where, data }) => Object.assign(db.apps.find((a) => a.id === where.id), data),
    };
    this.monitoringLog = { create: async ({ data }) => db.logs.push(data), deleteMany: async () => ({ count: 0 }) };
    this.uptimeDailySummary = { findFirst: async () => null, create: async () => ({}), update: async () => ({}) };
    this.incident = {
      findFirst: async ({ where }) => db.incidents.find((i) => i.applicationId === where.applicationId && i.status !== "resolved") ?? null,
      create: async ({ data }) => { const row = { id: db.nextIncidentId++, ...data }; db.incidents.push(row); return row; },
    };
    this.notification = { createMany: async ({ data }) => { db.notifications.push(...data); } };
  }
}
const fakeAxios = {
  get: async (url) => {
    if (upApps.has(url)) return { status: 200 };
    const err = new Error("timeout of 15000ms exceeded");
    throw err;
  },
};

const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === "@prisma/client") return { PrismaClient: FakePrisma };
  if (request === "axios") return fakeAxios;
  return origLoad.call(this, request, ...rest);
};

process.env.WA_ALERT_TARGETS = "6281234567890";
process.env.WA_BOT_URL = "http://bot.test:3005";
const botCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  botCalls.push({ url, body: JSON.parse(init.body) });
  return { ok: true, status: 200 };
};
const { runUptimeCheck } = require("../workers/uptimeWorker");
test.after(() => { Module._load = origLoad; globalThis.fetch = realFetch; });

test("siklus cek: hanya aplikasi yang DOWN memicu satu pesan rekap WA + catatan notifikasi; tidak dobel di siklus berikutnya", async () => {
  db.apps = [
    { id: 1, name: "Sapawarga", url: "https://sapawarga.test", isActive: true },
    { id: 2, name: "Sidebar Jabar", url: "https://sidebar.test", isActive: true },
    { id: 3, name: "Smart Jabar", url: "https://smart.test", isActive: true },
  ];
  upApps.add("https://sapawarga.test");

  const before = Date.now();
  await runUptimeCheck();
  await waitFor(() => botCalls.length === 1 && db.notifications.length === 2);

  assert.equal(db.incidents.length, 2);
  assert.deepEqual(db.incidents.map((i) => i.applicationId).sort(), [2, 3]);
  assert.equal(botCalls[0].url, "http://bot.test:3005/api/send-wa");
  assert.equal(botCalls[0].body.nomor, "6281234567890");
  assert.match(botCalls[0].body.pesan, /Terdapat 2 aplikasi yang terdeteksi DOWN/);
  assert.match(botCalls[0].body.pesan, /Sidebar Jabar/);
  assert.doesNotMatch(botCalls[0].body.pesan, /Sapawarga/);
  assert.ok(botCalls[0].body.t0 >= before && botCalls[0].body.t0 <= Date.now()); // t0 = saat terdeteksi
  assert.deepEqual(db.notifications.map((n) => n.incidentId).sort(), [1, 2]);
  assert.ok(db.notifications.every((n) => n.status === "SENT" && n.channel === "WHATSAPP"));

  // siklus kedua: insiden masih terbuka -> tidak ada alert baru
  await runUptimeCheck();
  await sleep(50);
  assert.equal(botCalls.length, 1);
  assert.equal(db.incidents.length, 2);
});

test("aplikasi yang semua UP tidak memicu notifikasi", async () => {
  botCalls.length = 0;
  db.incidents.length = 0;
  db.notifications.length = 0;
  db.apps = [{ id: 9, name: "Sehat", url: "https://sehat.test", isActive: true }];
  upApps.add("https://sehat.test");
  await runUptimeCheck();
  await sleep(50);
  assert.equal(botCalls.length, 0);
  assert.equal(db.incidents.length, 0);
});

test("burst: 150 aplikasi down serentak -> 1 siklus, 1 pesan rekap (dipecah bot), 150 insiden & 150 catatan", async () => {
  botCalls.length = 0;
  db.incidents.length = 0;
  db.notifications.length = 0;
  db.apps = Array.from({ length: 150 }, (_, i) => ({ id: 100 + i, name: `Mock ${i + 1}`, url: `https://mock-${i + 1}.test`, isActive: true }));
  await runUptimeCheck();
  await waitFor(() => botCalls.length === 1 && db.notifications.length === 150);
  assert.equal(db.incidents.length, 150);
  assert.match(botCalls[0].body.pesan, /Terdapat 150 aplikasi/);
  assert.match(botCalls[0].body.pesan, /dan 50 aplikasi lainnya/); // batas default 100 aplikasi dirinci
});
