const nodemailer = require("nodemailer");
const prisma = require("../../shared/db/prisma");
const { assertSafeTargetUrl } = require("../../shared/security/urlGuard");
const { createWhatsAppNotifier } = require("../../shared/notifier/whatsappNotifier");
const { recordAuditLog } = require("../audit/audit.service");

const ALLOWED_SMTP_PORTS = new Set([25, 465, 587, 2525]);
const waNotifier = createWhatsAppNotifier({ prisma });

async function testSmtp({ host: rawHost, port: rawPort, user: rawUser, pass: rawPass } = {}) {
  const host = String(rawHost || "").trim();
  const port = Number.parseInt(String(rawPort || "587"), 10);
  const user = String(rawUser || "").trim();
  const pass = String(rawPass || "");

  if (!host || !ALLOWED_SMTP_PORTS.has(port)) {
    return {
      status: 400,
      body: {
        success: false,
        latencyMs: 0,
        message: "Host SMTP wajib diisi dan port harus salah satu dari 25, 465, 587, atau 2525.",
      },
    };
  }

  try {
    await assertSafeTargetUrl(`https://${host}`, { resolveDns: true });
  } catch (err) {
    return {
      status: 400,
      body: { success: false, latencyMs: 0, message: `Host SMTP ditolak: ${err.message}` },
    };
  }

  try {
    const start = Date.now();
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
    });
    await transporter.verify();
    const latencyMs = Date.now() - start;
    return {
      status: 200,
      body: { success: true, latencyMs, message: `SMTP berhasil terhubung (${latencyMs}ms)` },
    };
  } catch {
    return {
      status: 502,
      body: {
        success: false,
        latencyMs: 0,
        message: "SMTP gagal terhubung: akses ditolak, kredensial salah, atau timeout.",
      },
    };
  }
}

async function testWebhook({ url: rawUrl } = {}) {
  const url = String(rawUrl || "").trim();
  if (!url) {
    return {
      status: 400,
      body: { success: false, latencyMs: 0, message: "URL Webhook wajib diisi." },
    };
  }

  try {
    await assertSafeTargetUrl(url, { resolveDns: true });
  } catch (err) {
    return {
      status: 400,
      body: { success: false, latencyMs: 0, message: `URL Webhook ditolak: ${err.message}` },
    };
  }

  try {
    const start = Date.now();
    const response = await fetch(url, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json", "User-Agent": "APTIKA-Monitor/2.0" },
      body: JSON.stringify({ event: "test_connection", message: "Ping dari Sistem Monitoring APTIKA" }),
      signal: AbortSignal.timeout(8000),
    });

    const latencyMs = Date.now() - start;
    if (response.ok) {
      return {
        status: 200,
        body: { success: true, latencyMs, message: `Webhook merespons OK (${latencyMs}ms)` },
      };
    }
    return {
      status: 502,
      body: { success: false, latencyMs, message: `Webhook membalas HTTP ${response.status}` },
    };
  } catch {
    return {
      status: 502,
      body: {
        success: false,
        latencyMs: 0,
        message: "Gagal menjangkau URL Webhook (timeout atau ditolak).",
      },
    };
  }
}

async function testWhatsApp({ target, targets, message } = {}, actorId = null, db = prisma) {
  const start = Date.now();
  try {
    const results = await waNotifier.sendTestMessage({
      targets: targets || target,
      message,
    });
    const latencyMs = Date.now() - start;
    const allOk = results.every((r) => r.ok);
    const successCount = results.filter((r) => r.ok).length;

    await recordAuditLog(db, {
      userId: actorId,
      action: "TEST_WHATSAPP_INTEGRATION",
      target: "WhatsApp Bot",
      details: { sent: successCount, total: results.length },
    });

    if (allOk) {
      return {
        status: 200,
        body: {
          success: true,
          latencyMs,
          message: `WhatsApp berhasil dikirim ke ${successCount} tujuan (${latencyMs}ms)`,
          results,
        },
      };
    }
    return {
      status: 502,
      body: {
        success: false,
        latencyMs,
        message: `Sebagian/seluruh pesan gagal terkirim (${successCount}/${results.length} berhasil)`,
        results,
      },
    };
  } catch (error) {
    return {
      status: 502,
      body: {
        success: false,
        latencyMs: Date.now() - start,
        message: `WhatsApp Gagal: ${error.message}`,
      },
    };
  }
}

function getWhatsAppConfig() {
  const cfg = waNotifier.getConfig();
  return {
    success: true,
    enabled: cfg.enabled,
    botUrl: cfg.botUrl,
    hasApiKey: Boolean(cfg.apiKey),
    mode: cfg.mode,
    targets: cfg.targets,
    personalTargets: cfg.personalTargets,
    groupTargets: cfg.groupTargets,
  };
}

async function listWhatsAppGroups() {
  try {
    const groups = await waNotifier.fetchBotGroups();
    return { status: 200, body: { success: true, data: groups } };
  } catch (error) {
    return {
      status: 502,
      body: { success: false, message: `Gagal mengambil daftar grup dari bot WA: ${error.message}` },
    };
  }
}

module.exports = {
  testSmtp,
  testWebhook,
  testWhatsApp,
  getWhatsAppConfig,
  listWhatsAppGroups,
};
