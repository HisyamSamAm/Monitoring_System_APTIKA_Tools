const net = require("node:net");
const tls = require("tls");
const { URL } = require("url");
const prisma = require("../src/shared/db/prisma");
const { assertSafeTargetUrl } = require("../src/shared/security/urlGuard");
const { createWhatsAppNotifier } = require("../src/shared/notifier/whatsappNotifier");
const { runInChunks } = require("../src/shared/utils/chunk");

const notifier = createWhatsAppNotifier({ prisma });

const INTERVAL_MS = 6 * 60 * 60 * 1000; // Setiap 6 jam
const CONCURRENCY = 15;
const CHECK_TIMEOUT_MS = 10_000;
const SSL_WARN_DAYS = Number.parseInt(process.env.WA_SSL_WARN_DAYS || "14", 10);
const ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 jam anti-spam cooldown

// shortcut: in-memory SSL alert cooldown per process; move to DB column if multi-instance workers are introduced
const lastSslAlertSentAt = new Map();
let isRunning = false;

function buildTlsConnectOptions(hostname, port) {
  const cleanHost = String(hostname || "").trim().replace(/^\[|\]$/g, "");
  const opts = {
    host: cleanHost,
    port,
    rejectUnauthorized: false,
    timeout: CHECK_TIMEOUT_MS,
  };
  if (net.isIP(cleanHost) === 0) {
    opts.servername = cleanHost;
  }
  return opts;
}

function checkCertificate(hostname, port, deps = {}) {
  const tlsConnect = deps.tlsConnect || tls.connect;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const socket = tlsConnect(buildTlsConnectOptions(hostname, port), () => {
        const cert = socket.getPeerCertificate();
        const protocol = socket.getProtocol();
        socket.end();

        if (!cert || !cert.valid_to) {
          finish({ error: "Sertifikat tidak valid atau tidak ditemukan" });
          return;
        }

        const validTo = new Date(cert.valid_to);
        if (Number.isNaN(validTo.getTime())) {
          finish({ error: "Tanggal masa berlaku sertifikat tidak valid" });
          return;
        }

        finish({
          validTo,
          issuer: cert.issuer?.O || cert.issuer?.CN || "Tidak diketahui",
          protocol: protocol || null,
        });
      });

      socket.on("timeout", () => {
        socket.destroy();
        finish({ error: "Timeout menghubungi server" });
      });

      socket.on("error", (err) => {
        finish({ error: err.message });
      });
    } catch (err) {
      finish({ error: err?.message || "Gagal memulai koneksi TLS" });
    }
  });
}

function parseTarget(rawUrl) {
  try {
    let finalUrl = rawUrl.trim();
    if (!finalUrl.startsWith("http://") && !finalUrl.startsWith("https://")) {
      finalUrl = "https://" + finalUrl;
    }
    const u = new URL(finalUrl);
    if (u.protocol !== "https:") return null;
    return { url: u.toString(), hostname: u.hostname, port: u.port ? Number(u.port) : 443 };
  } catch {
    return null;
  }
}

function shouldSendSslAlert(appId, nowMs = Date.now()) {
  const prev = lastSslAlertSentAt.get(appId);
  if (prev && nowMs - prev < ALERT_COOLDOWN_MS) return false;
  return true;
}

async function checkOne(app, sslAlerts = [], deps = {}) {
  const db = deps.prisma || prisma;
  const certChecker = deps.checkCertificate || checkCertificate;
  const nowMs = deps.nowMs || Date.now();

  if (!app.url) return;
  const target = parseTarget(app.url);
  if (!target) return;

  try {
    await assertSafeTargetUrl(target.url, { resolveDns: !deps.checkCertificate });
  } catch {
    return;
  }

  const result = await certChecker(target.hostname, target.port);
  if (result.error || !(result.validTo instanceof Date) || Number.isNaN(result.validTo.getTime())) {
    return;
  }

  try {
    await db.application.update({
      where: { id: app.id },
      data: {
        sslValidTo: result.validTo,
        sslIssuer: result.issuer,
        sslProtocol: result.protocol,
        sslCheckedAt: new Date(nowMs),
      },
    });

    const daysLeft = Math.round((result.validTo.getTime() - nowMs) / 86400000);
    if (daysLeft <= SSL_WARN_DAYS && shouldSendSslAlert(app.id, nowMs)) {
      lastSslAlertSentAt.set(app.id, nowMs);
      sslAlerts.push({
        app: { id: app.id, name: app.name, url: app.url },
        daysLeft,
        validTo: result.validTo,
      });
    }
  } catch (dbErr) {
    console.error(`❌ [sslWorker] Gagal update DB untuk ${app.name}:`, dbErr.message);
  }
}

async function runSslCheck(deps = {}) {
  if (isRunning) return { skipped: true };
  isRunning = true;
  const db = deps.prisma || prisma;
  const activeNotifier = deps.notifier || notifier;
  const startedAt = Date.now();

  try {
    const apps = await db.application.findMany({
      where: { isActive: true, url: { not: "" } },
    });

    const sslAlerts = [];
    await runInChunks(apps, CONCURRENCY, (app) => checkOne(app, sslAlerts, deps));

    const duration = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`🔒 [sslWorker] Selesai — ${apps.length} URL diproses dalam ${duration} detik.`);

    if (sslAlerts.length > 0) {
      sslAlerts.sort((a, b) => a.daysLeft - b.daysLeft);
      await activeNotifier
        .notifySslWarnings(sslAlerts)
        .catch((err) => console.error("❌ [sslWorker] Gagal kirim WA SSL alert:", err.message));
    }
    return { skipped: false, alertsSent: sslAlerts.length };
  } catch (err) {
    console.error("❌ [sslWorker] Gagal:", err.message);
    return { skipped: false, error: err.message };
  } finally {
    isRunning = false;
  }
}

function startSslWorker() {
  console.log(`🕒 [sslWorker] Worker berjalan setiap ${INTERVAL_MS / 3600000} jam (cooldown alert 24 jam).`);
  runSslCheck();
  setInterval(runSslCheck, INTERVAL_MS);
}

if (require.main === module) {
  runSslCheck().then(() => process.exit(0));
}

module.exports = {
  startSslWorker,
  runSslCheck,
  checkOne,
  buildTlsConnectOptions,
  checkCertificate,
  shouldSendSslAlert,
  _resetCooldowns: () => lastSslAlertSentAt.clear(),
};
