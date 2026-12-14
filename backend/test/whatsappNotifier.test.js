const assert = require("node:assert/strict");
const test = require("node:test");
const { createWhatsAppNotifier, buildSummaryMessage } = require("../src/shared/notifier/whatsappNotifier");

const quiet = { log() {}, warn() {}, error() {} };
const event = (id, name, detectedAt = 1_000) => ({
  incidentId: id,
  app: { id, name, url: `https://${name.toLowerCase().replace(/\s+/g, "-")}.go.id` },
  detectedAt,
});

function harness({ env = {}, fetchImpl, notificationFails = false } = {}) {
  const calls = [];
  const created = [];
  const prisma = {
    notification: {
      createMany: async ({ data }) => {
        if (notificationFails) throw new Error("db down");
        created.push(...data);
      },
    },
  };
  const notifier = createWhatsAppNotifier({
    prisma,
    env: { WA_ALERT_TARGETS: "6281234567890", ...env },
    logger: quiet,
    now: () => 5_000,
    fetchImpl:
      fetchImpl ??
      (async (url, init) => {
        calls.push({ url, init, body: JSON.parse(init.body) });
        return { ok: true, status: 200 };
      }),
  });
  return { notifier, calls, created };
}

test("tanpa WA_ALERT_TARGETS notifikasi nonaktif: tidak ada request, tidak ada error", async () => {
  const { notifier, calls, created } = harness({ env: { WA_ALERT_TARGETS: "" } });
  assert.deepEqual(await notifier.notifyNewIncidents([event(1, "Sidebar")]), { skipped: "disabled" });
  assert.equal(calls.length, 0);
  assert.equal(created.length, 0);
});

test("WA_ALERTS_ENABLED=false mematikan sementara", async () => {
  const { notifier, calls } = harness({ env: { WA_ALERTS_ENABLED: "false" } });
  assert.deepEqual(await notifier.notifyNewIncidents([event(1, "Sidebar")]), { skipped: "disabled" });
  assert.equal(calls.length, 0);
});

test("tanpa event -> tidak melakukan apa pun", async () => {
  const { notifier, calls } = harness();
  assert.deepEqual(await notifier.notifyNewIncidents([]), { skipped: "no-events" });
  assert.equal(calls.length, 0);
});

test("mode summary: satu pesan rekap per tujuan, t0 = waktu deteksi paling awal, dicatat per insiden", async () => {
  const { notifier, calls, created } = harness({ env: { WA_ALERT_TARGETS: "6281111111111, 120363012345678901@g.us" } });
  const result = await notifier.notifyNewIncidents([event(1, "Sidebar Jabar", 2_000), event(2, "Smart Jabar", 1_500)]);

  assert.equal(calls.length, 2); // 2 tujuan, bukan 2 x 2
  assert.equal(calls[0].url, "http://127.0.0.1:3005/api/send-wa");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(calls.map((c) => c.body.nomor), ["6281111111111", "120363012345678901@g.us"]);
  assert.equal(calls[0].body.t0, 1_500);
  assert.equal(calls[0].body.async, false);
  assert.match(calls[0].body.pesan, /PERINGATAN SISTEM/);
  assert.match(calls[0].body.pesan, /Terdapat 2 aplikasi yang terdeteksi DOWN/);
  assert.match(calls[0].body.pesan, /1\. Sidebar Jabar \(URL: https:\/\/sidebar-jabar\.go\.id\)/);

  assert.equal(created.length, 4); // 2 insiden x 2 tujuan
  assert.ok(created.every((r) => r.channel === "WHATSAPP" && r.status === "SENT" && r.sentAt instanceof Date));
  assert.deepEqual(created.map((r) => r.incidentId).sort(), [1, 1, 2, 2]);
  assert.deepEqual(result, { sent: 4, queued: 0, failed: 0 });
});

test("pesan rekap dipotong sesuai WA_ALERT_MAX_APPS dan menyebut sisanya", async () => {
  const many = Array.from({ length: 150 }, (_, i) => event(i + 1, `App ${i + 1}`));
  const text = buildSummaryMessage(many, { maxApps: 100, at: 0 });
  assert.match(text, /Terdapat 150 aplikasi/);
  assert.match(text, /100\. App 100/);
  assert.doesNotMatch(text, /101\. App 101/);
  assert.match(text, /dan 50 aplikasi lainnya/);
});

test("mode each: satu pesan per aplikasi per tujuan, async ke antrean bot, t0 per aplikasi", async () => {
  const { notifier, calls, created } = harness({
    env: { WA_ALERT_MODE: "each" },
    fetchImpl: async (url, init) => {
      calls.push({ body: JSON.parse(init.body) });
      return { ok: true, status: 202 };
    },
  });
  // fetchImpl di atas menimpa 'calls' milik harness; ambil dari closure lokal
  function calls_() { return calls; }
  void calls_;
  const events = Array.from({ length: 25 }, (_, i) => event(i + 1, `App ${i + 1}`, 1_000 + i));
  const result = await notifier.notifyNewIncidents(events);
  assert.equal(created.length, 25);
  assert.ok(created.every((r) => r.status === "QUEUED" && r.sentAt === null));
  assert.deepEqual(result, { sent: 0, queued: 25, failed: 0 });
});

test("mode each: payload tiap pesan benar", async () => {
  const seen = [];
  const { notifier } = harness({
    env: { WA_ALERT_MODE: "each" },
    fetchImpl: async (_url, init) => { seen.push(JSON.parse(init.body)); return { ok: true, status: 202 }; },
  });
  await notifier.notifyNewIncidents([event(7, "Sapawarga", 1_234), event(8, "SIAP", 1_300)]);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.map((s) => [s.t0, s.async]), [[1_234, true], [1_300, true]]);
  assert.match(seen[0].pesan, /APLIKASI DOWN[\s\S]*Sapawarga[\s\S]*URL: https:\/\/sapawarga\.go\.id/);
});

test("bot mati / HTTP error -> status FAILED dicatat, tidak melempar error", async () => {
  const down = harness({ fetchImpl: async () => { throw new Error("ECONNREFUSED"); } });
  assert.deepEqual(await down.notifier.notifyNewIncidents([event(1, "A")]), { sent: 0, queued: 0, failed: 1 });
  assert.equal(down.created[0].status, "FAILED");
  assert.equal(down.created[0].sentAt, null);

  const http503 = harness({ fetchImpl: async () => ({ ok: false, status: 503 }) });
  assert.deepEqual(await http503.notifier.notifyNewIncidents([event(1, "A"), event(2, "B")]), { sent: 0, queued: 0, failed: 2 });
});

test("API key & URL bot dari env; kegagalan DB tidak menjatuhkan worker", async () => {
  const seen = [];
  const { notifier } = harness({
    env: { WA_BOT_API_KEY: "rahasia", WA_BOT_URL: "http://bot.internal:4000/" },
    notificationFails: true,
    fetchImpl: async (url, init) => { seen.push({ url, headers: init.headers }); return { ok: true, status: 200 }; },
  });
  const result = await notifier.notifyNewIncidents([event(1, "A")]);
  assert.equal(seen[0].url, "http://bot.internal:4000/api/send-wa");
  assert.equal(seen[0].headers["x-api-key"], "rahasia");
  assert.deepEqual(result, { sent: 1, queued: 0, failed: 0 });
});

test("isGroupTarget & formatWhatsAppTarget tidak salah menganggap nomor bertanda hubung sebagai grup", () => {
  const { isGroupTarget, formatWhatsAppTarget } = require("../src/shared/notifier/whatsappNotifier");
  assert.equal(isGroupTarget("0812-3456-7890"), false);
  assert.equal(formatWhatsAppTarget("0812-3456-7890"), "6281234567890");
  assert.equal(isGroupTarget("120363012345678901@g.us"), true);
  assert.equal(formatWhatsAppTarget("120363012345678901@g.us"), "120363012345678901@g.us");
  assert.equal(isGroupTarget("628123456789-1600000000"), true);
});
