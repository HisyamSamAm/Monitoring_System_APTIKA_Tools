"use strict";

/**
 * Notifier WhatsApp: mengirim alert insiden ke bot WA (wa-bot-riset, berbasis Baileys)
 * lewat HTTP POST {BOT}/api/send-wa, lalu mencatat hasilnya ke tabel notifications.
 *
 * Konfigurasi (backend/.env) — dibaca setiap kali dipanggil:
 *   WA_ALERT_TARGETS   Nomor pribadi / JID grup tujuan, pisahkan koma. Kosong = notifikasi WA nonaktif.
 *                      contoh: 6281234567890,120363012345678901@g.us
 *   WA_ALERT_PERSONAL  (Opsional) Daftar nomor chat pribadi tambahan, pisahkan koma.
 *   WA_ALERT_GROUPS    (Opsional) Daftar JID grup tambahan (@g.us), pisahkan koma.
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

/**
 * Mengecek apakah string target merupakan ID Grup WhatsApp (tidak salah mengira nomor 0812-3456-7890 sebagai grup)
 */
function isGroupTarget(target) {
  if (!target || typeof target !== "string") return false;
  const raw = target.trim();
  if (!raw) return false;
  if (raw.endsWith("@g.us")) {
    const local = raw.slice(0, -5);
    return /^[\d-]+$/.test(local) && local.length >= 6;
  }
  if (/^\d{8,}-\d{8,}$/.test(raw)) return true;
  if (/^120363\d{10,}$/.test(raw)) return true;
  return false;
}

/**
 * Normalisasi input target (Nomor Pribadi maupun ID Grup) agar siap dikirim ke bot Baileys:
 * - Grup: memastikan berakhiran "@g.us" (contoh: "120363012345678901@g.us")
 * - Pribadi: menormalisasi "08..." / "+628..." menjadi "628..." (contoh: "6281234567890")
 */
function formatWhatsAppTarget(target) {
  if (!target || typeof target !== "string") return null;
  const raw = target.trim();
  if (!raw) return null;

  // 1. Jika terdeteksi sebagai Grup WhatsApp
  if (isGroupTarget(raw)) {
    return raw.endsWith("@g.us") ? raw : `${raw}@g.us`;
  }

  // 2. Jika sudah berformat JID personal (@s.whatsapp.net), ambil nomornya lalu normalisasi
  const withoutDomain = raw.endsWith("@s.whatsapp.net")
    ? raw.replace(/@s\.whatsapp\.net$/, "")
    : raw;

  let cleaned = withoutDomain.replace(/[^0-9]/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "62" + cleaned.slice(1);
  } else if (cleaned.startsWith("8")) {
    cleaned = "62" + cleaned;
  }

  if (cleaned.length < 9) return null;
  return cleaned;
}

/**
 * Alias fungsi jika dibutuhkan format JID lengkap (@s.whatsapp.net / @g.us)
 */
function formatWhatsAppJid(target) {
  const formatted = formatWhatsAppTarget(target);
  if (!formatted) return null;
  return formatted.endsWith("@g.us") ? formatted : `${formatted}@s.whatsapp.net`;
}

/**
 * Memecah string (dipisah koma, titik koma, atau baris baru) atau array
 * menjadi daftar target unik yang sudah dinormalisasi (bisa gabungan grup & pribadi)
 */
function parseTargets(targets) {
  if (!targets) return [];
  const rawList = Array.isArray(targets)
    ? targets
    : String(targets).split(/[,;\n]+/);

  const normalized = rawList
    .map((item) => formatWhatsAppTarget(item))
    .filter(Boolean);

  return [...new Set(normalized)];
}

function parseTargetsToJids(targets) {
  return parseTargets(targets)
    .map((t) => (t.endsWith("@g.us") ? t : `${t}@s.whatsapp.net`));
}

function readConfig(env) {
  // Gabungkan WA_ALERT_TARGETS, WA_ALERT_PERSONAL, dan WA_ALERT_GROUPS bila ada
  const combinedRaw = [
    env.WA_ALERT_TARGETS || "",
    env.WA_ALERT_PERSONAL || "",
    env.WA_ALERT_GROUPS || "",
  ]
    .filter(Boolean)
    .join(",");

  const targets = parseTargets(combinedRaw);

  return {
    targets,
    personalTargets: targets.filter((t) => !isGroupTarget(t)),
    groupTargets: targets.filter((t) => isGroupTarget(t)),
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

function buildSslWarningMessage(sslEvents, { maxApps = 100, at = Date.now() } = {}) {
  const shown = sslEvents.slice(0, maxApps);
  const lines = shown.map((e, i) => {
    const statusText = e.daysLeft <= 0 ? `EXPIRED (${Math.abs(e.daysLeft)} hari lalu)` : `Sisa ${e.daysLeft} hari`;
    return `${i + 1}. ${e.app.name} — *${statusText}* (URL: ${e.app.url})`;
  });
  const rest = sslEvents.length - shown.length;
  let text = `🔒 PERINGATAN SERTIFIKAT SSL! [${jam(at)}] 🔒\n\nTerdapat ${sslEvents.length} aplikasi dengan sertifikat SSL mendekati/melewati masa kedaluwarsa:\n\n${lines.join("\n")}`;
  if (rest > 0) text += `\n\n…dan ${rest} aplikasi lainnya. Cek menu SSL Monitor di dashboard.`;
  return text;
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
    const normalizedTarget = formatWhatsAppTarget(target) || target;
    try {
      const res = await fetchImpl(`${cfg.botUrl}/api/send-wa`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.apiKey ? { "x-api-key": cfg.apiKey } : {}),
        },
        body: JSON.stringify({
          nomor: normalizedTarget,
          pesan,
          t0,
          async: asyncMode,
        }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (!res.ok) return { ok: false, status: "FAILED", error: `bot membalas HTTP ${res.status}` };
      return { ok: true, status: res.status === 202 ? "QUEUED" : "SENT" };
    } catch (err) {
      return { ok: false, status: "FAILED", error: err.message };
    }
  }

  /**
   * Mengirim notifikasi insiden aplikasi DOWN ke semua target (Grup & Chat Pribadi)
   * @param {Array<{incidentId:number, app:{id:number,name:string,url:string}, detectedAt:number, targets?:string|string[]}>} events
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
      // Satu pesan per aplikasi ke masing-masing target (grup & pribadi)
      const jobs = events.flatMap((event) => {
        const eventTargets = parseTargets([
          ...cfg.targets,
          ...(event.targets ? parseTargets(event.targets) : []),
        ]);
        return eventTargets.map((target) => ({ event, target }));
      });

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
          const label = isGroupTarget(target) ? `Grup (${target})` : `Chat Pribadi (${target})`;
          if (!result.ok) {
            logger.error(`[WA] Gagal mengirim rekap ${events.length} aplikasi ke ${label}: ${result.error}`);
          } else {
            logger.log(`[WA] Rekap ${events.length} aplikasi DOWN ${result.status === "QUEUED" ? "masuk antrean" : "terkirim"} ke ${label}.`);
          }
          for (const event of events) record(event, target, result);
        }),
      );
    }

    if (prisma?.notification && rows.length > 0) {
      try {
        await prisma.notification.createMany({ data: rows });
      } catch (err) {
        logger.error("[DB] Gagal menyimpan catatan notifikasi WhatsApp:", err.message);
      }
    }

    const count = (status) => rows.filter((r) => r.status === status).length;
    return { sent: count("SENT"), queued: count("QUEUED"), failed: count("FAILED") };
  }

  /**
   * Mengirim notifikasi peringatan sertifikat SSL ke semua target (Grup & Chat Pribadi)
   * @param {Array<{app:{id:number,name:string,url:string}, daysLeft:number, validTo:Date}>} sslEvents
   */
  async function notifySslWarnings(sslEvents) {
    if (!sslEvents?.length) return { skipped: "no-events" };

    const cfg = readConfig(env);
    if (!cfg.enabled) return { skipped: "disabled" };

    const t0 = now();
    const text = buildSslWarningMessage(sslEvents, { maxApps: cfg.maxApps, at: t0 });
    const results = await Promise.all(
      cfg.targets.map(async (target) => {
        const result = await post(cfg, target, text, t0, false);
        const label = isGroupTarget(target) ? `Grup (${target})` : `Chat Pribadi (${target})`;
        if (!result.ok) {
          logger.error(`[WA-SSL] Gagal mengirim peringatan SSL ke ${label}: ${result.error}`);
        } else {
          logger.log(`[WA-SSL] Peringatan ${sslEvents.length} SSL aplikasi terkirim ke ${label}.`);
        }
        return { target, ...result };
      }),
    );

    const count = (status) => results.filter((r) => r.status === status).length;
    return { sent: count("SENT"), queued: count("QUEUED"), failed: count("FAILED") };
  }

  /**
   * Mengirim pesan tes manual ke target tertentu (Grup / Pribadi) atau ke default WA_ALERT_TARGETS
   */
  async function sendTestMessage({ targets, message } = {}) {
    const cfg = readConfig(env);
    const targetList = targets ? parseTargets(targets) : cfg.targets;

    if (targetList.length === 0) {
      throw new Error("Target nomor pribadi atau JID grup (@g.us) belum diisi.");
    }

    const text =
      message ||
      `✅ *[TEST NOTIFIKASI APTIKA]*\nWaktu: ${jam(now())}\nKoneksi WhatsApp Baileys ke Chat Pribadi & Grup berjalan normal.`;

    const results = await Promise.all(
      targetList.map(async (target) => {
        const res = await post(cfg, target, text, now(), false);
        return {
          target,
          type: isGroupTarget(target) ? "GROUP" : "PERSONAL",
          ...res,
        };
      }),
    );

    return results;
  }

  /**
   * Mengambil daftar grup yang diikuti bot dari endpoint {WA_BOT_URL}/api/groups
   */
  async function fetchBotGroups() {
    const cfg = readConfig(env);
    const res = await fetchImpl(`${cfg.botUrl}/api/groups`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { "x-api-key": cfg.apiKey } : {}),
      },
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`Bot merespons HTTP ${res.status} saat mengambil daftar grup`);
    }
    return await res.json();
  }

  return {
    notifyNewIncidents,
    notifySslWarnings,
    sendTestMessage,
    fetchBotGroups,
    getConfig: () => readConfig(env),
  };
}

module.exports = {
  createWhatsAppNotifier,
  buildSummaryMessage,
  buildSingleMessage,
  buildSslWarningMessage,
  isGroupTarget,
  formatWhatsAppTarget,
  formatWhatsAppJid,
  parseTargets,
  parseTargetsToJids,
};