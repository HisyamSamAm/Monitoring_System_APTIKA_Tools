"use strict";

/**
 * Notifier WhatsApp: mengirim alert insiden ke bot WA (wa-bot-riset, berbasis Baileys)
 * lewat HTTP POST {BOT}/api/send-wa, lalu mencatat hasilnya ke tabel notifications.
 *
 * Konfigurasi (backend/.env) — dibaca setiap kali dipanggil:
 *   WA_ALERT_TARGETS   Nomor / JID grup tujuan, pisahkan koma. Kosong = notifikasi WA nonaktif.
 *                      contoh: 6281234567890,120363012345678901@g.us
 *   WA_BOT_URL         default http://127.0.0.1:3005
 *   WA_BOT_API_KEY     isi bila bot memakai API_KEY
 *   WA_ALERT_MODE      "summary" (default: 1 pesan rekap per siklus) | "each" (1 pesan per aplikasi, untuk uji burst)
 *   WA_ALERT_MAX_APPS  batas aplikasi yang dirinci di pesan rekap (default 100)
 *   WA_BOT_TIMEOUT_MS  default 60000
 *   WA_ALERTS_ENABLED  isi "false" untuk mematikan sementara
 *
 * Field `t0` (waktu gangguan terdeteksi, epoch ms) ikut dikirim ke bot supaya bot bisa menghitung
 * delay alerting (t1 - t0) untuk keperluan penelitian.
 */

const toInt = (value, fallback) => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const jam = (ms) =>
  new Date(ms).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour12: false }).replace(/:/g, ".");

function readConfig(env) {
  const targets = String(env.WA_ALERT_TARGETS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    targets,
    enabled: targets.length > 0 && env.WA_ALERTS_ENABLED !== "false",
    botUrl: (env.WA_BOT_URL || "http://127.0.0.1:3005").replace(/\/+$/, ""),
    apiKey: env.WA_BOT_API_KEY || null,
    mode: String(env.WA_ALERT_MODE || "summary").toLowerCase() === "each" ? "each" : "summary",
    maxApps: toInt(env.WA_ALERT_MAX_APPS, 100),
    timeoutMs: toInt(env.WA_BOT_TIMEOUT_MS, 60000),
  };
}

function buildSummaryMessage(events, { maxApps, at }) {
  const shown = events.slice(0, maxApps);
  const lines = shown.map((e, i) => `${i + 1}. ${e.app.name} (URL: ${e.app.url})`);
  const rest = events.length - shown.length;
  let text = `🚨 PERINGATAN SISTEM! [${jam(at)}] 🚨\n\nTerdapat ${events.length} aplikasi yang terdeteksi DOWN:\n\n${lines.join("\n")}`;
  if (rest > 0) text += `\n\n…dan ${rest} aplikasi lainnya. Cek dashboard monitoring untuk daftar lengkap.`;
  return text;
}

function buildSingleMessage(event) {
  return `🚨 APLIKASI DOWN [${jam(event.detectedAt)}]\n${event.app.name}\nURL: ${event.app.url}`;
}

function createWhatsAppNotifier({
  prisma,
  env = process.env,
  fetchImpl = (...args) => globalThis.fetch(...args),
  logger = console,
  now = Date.now,
} = {}) {
  let warnedDisabled = false;

  async function post(cfg, target, pesan, t0, asyncMode) {
    try {
      const res = await fetchImpl(`${cfg.botUrl}/api/send-wa`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(cfg.apiKey ? { "x-api-key": cfg.apiKey } : {}) },
        body: JSON.stringify({ nomor: target, pesan, t0, async: asyncMode }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (!res.ok) return { ok: false, status: "FAILED", error: `bot membalas HTTP ${res.status}` };
      return { ok: true, status: res.status === 202 ? "QUEUED" : "SENT" };
    } catch (err) {
      return { ok: false, status: "FAILED", error: err.message };
    }
  }

  /**
   * @param {Array<{incidentId:number, app:{id:number,name:string,url:string}, detectedAt:number}>} events
   * @returns {Promise<{skipped?:string, sent?:number, failed?:number, queued?:number}>}
   */
  async function notifyNewIncidents(events) {
    if (!events?.length) return { skipped: "no-events" };

    const cfg = readConfig(env);
    if (!cfg.enabled) {
      if (!warnedDisabled) {
        warnedDisabled = true;
        logger.warn("[WA] Notifikasi WhatsApp nonaktif (WA_ALERT_TARGETS kosong / WA_ALERTS_ENABLED=false).");
      }
      return { skipped: "disabled" };
    }

    // Hasil per (insiden x tujuan) untuk dicatat ke tabel notifications.
    const rows = [];
    const record = (event, target, result) =>
      rows.push({
        incidentId: event.incidentId,
        channel: "WHATSAPP",
        recipient: target,
        message: `Peringatan: Aplikasi ${event.app.name} terdeteksi DOWN.`,
        status: result.status,
        sentAt: result.status === "SENT" ? new Date(now()) : null,
        isRead: false,
      });

    if (cfg.mode === "each") {
      // Satu pesan per aplikasi. Dimasukkan ke antrean bot (async) — bot yang mengatur jeda kirim.
      const jobs = events.flatMap((event) => cfg.targets.map((target) => ({ event, target })));
      const CHUNK = 10;
      for (let i = 0; i < jobs.length; i += CHUNK) {
        await Promise.all(
          jobs.slice(i, i + CHUNK).map(async ({ event, target }) => {
            const result = await post(cfg, target, buildSingleMessage(event), event.detectedAt, true);
            if (!result.ok) logger.error(`[WA] Gagal mengirim alert ${event.app.name} ke ${target}: ${result.error}`);
            record(event, target, result);
          }),
        );
      }
    } else {
      const t0 = Math.min(...events.map((e) => e.detectedAt));
      const text = buildSummaryMessage(events, { maxApps: cfg.maxApps, at: now() });
      await Promise.all(
        cfg.targets.map(async (target) => {
          const result = await post(cfg, target, text, t0, false);
          if (!result.ok) logger.error(`[WA] Gagal mengirim rekap ${events.length} aplikasi ke ${target}: ${result.error}`);
          else logger.log(`[WA] Rekap ${events.length} aplikasi DOWN ${result.status === "QUEUED" ? "masuk antrean" : "terkirim"} ke ${target}.`);
          for (const event of events) record(event, target, result);
        }),
      );
    }

    try {
      await prisma.notification.createMany({ data: rows });
    } catch (err) {
      logger.error("[DB] Gagal menyimpan catatan notifikasi WhatsApp:", err.message);
    }

    const count = (status) => rows.filter((r) => r.status === status).length;
    return { sent: count("SENT"), queued: count("QUEUED"), failed: count("FAILED") };
  }

  return { notifyNewIncidents };
}

module.exports = { createWhatsAppNotifier, buildSummaryMessage, buildSingleMessage };
