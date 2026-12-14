const express = require("express");
const router = express.Router();
const nodemailer = require("nodemailer");
const { authenticateToken } = require("../shared/middlewares/auth");
const { authorizeRoles } = require("../shared/middlewares/rbac");
const { assertSafeTargetUrl } = require("../shared/security/urlGuard");
const { createWhatsAppNotifier } = require("../shared/notifier/whatsappNotifier");
const { recordAuditLog } = require("../modules/audit/audit.service");
const prisma = require("../shared/db/prisma");

const waNotifier = createWhatsAppNotifier();
const ALLOWED_SMTP_PORTS = new Set([25, 465, 587, 2525]);

// Semua endpoint integrasi dibatasi khusus Super Admin
router.use(authenticateToken, authorizeRoles("super_admin"));

// 1. Uji Koneksi SMTP Email (test-only, SSRF-guarded)
router.post("/test-smtp", async (req, res) => {
  const host = String(req.body?.host || "").trim();
  const port = Number.parseInt(String(req.body?.port || "587"), 10);
  const user = String(req.body?.user || "").trim();
  const pass = String(req.body?.pass || "");

  if (!host || !ALLOWED_SMTP_PORTS.has(port)) {
    return res.status(400).json({
      success: false,
      latencyMs: 0,
      message: "Host SMTP wajib diisi dan port harus salah satu dari 25, 465, 587, atau 2525.",
    });
  }

  try {
    await assertSafeTargetUrl(`https://${host}`, { resolveDns: true });
  } catch (err) {
    return res.status(400).json({
      success: false,
      latencyMs: 0,
      message: `Host SMTP ditolak: ${err.message}`,
    });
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
    return res.json({ success: true, latencyMs, message: `SMTP berhasil terhubung (${latencyMs}ms)` });
  } catch {
    return res.status(502).json({
      success: false,
      latencyMs: 0,
      message: "SMTP gagal terhubung: akses ditolak, kredensial salah, atau timeout.",
    });
  }
});

// 2. Uji Koneksi Webhook (test-only, SSRF-guarded)
router.post("/test-webhook", async (req, res) => {
  const url = String(req.body?.url || "").trim();
  if (!url) {
    return res.status(400).json({ success: false, latencyMs: 0, message: "URL Webhook wajib diisi." });
  }

  try {
    await assertSafeTargetUrl(url, { resolveDns: true });
  } catch (err) {
    return res.status(400).json({
      success: false,
      latencyMs: 0,
      message: `URL Webhook ditolak: ${err.message}`,
    });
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
      return res.json({ success: true, latencyMs, message: `Webhook merespons OK (${latencyMs}ms)` });
    }
    return res.status(502).json({
      success: false,
      latencyMs,
      message: `Webhook membalas HTTP ${response.status}`,
    });
  } catch {
    return res.status(502).json({
      success: false,
      latencyMs: 0,
      message: "Gagal menjangkau URL Webhook (timeout atau ditolak).",
    });
  }
});

// 3. Uji Kirim Pesan WhatsApp Baileys via Backend Proxy
router.post("/test-whatsapp", async (req, res) => {
  const { target, targets, message } = req.body || {};
  const start = Date.now();
  try {
    const results = await waNotifier.sendTestMessage({
      targets: targets || target,
      message,
    });

    const latencyMs = Date.now() - start;
    const allOk = results.every((r) => r.ok);
    const successCount = results.filter((r) => r.ok).length;

    await recordAuditLog(prisma, {
      userId: req.user?.id,
      action: "TEST_WHATSAPP_INTEGRATION",
      target: "WhatsApp Bot",
      details: { sent: successCount, total: results.length },
    });

    if (allOk) {
      return res.json({
        success: true,
        latencyMs,
        message: `WhatsApp berhasil dikirim ke ${successCount} tujuan (${latencyMs}ms)`,
        results,
      });
    }
    return res.status(502).json({
      success: false,
      latencyMs,
      message: `Sebagian/seluruh pesan gagal terkirim (${successCount}/${results.length} berhasil)`,
      results,
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      latencyMs: Date.now() - start,
      message: `WhatsApp Gagal: ${error.message}`,
    });
  }
});

// 4. Konfigurasi WhatsApp Aktif (API Key disensor -> boolean hasApiKey)
router.get("/whatsapp/config", (_req, res) => {
  const cfg = waNotifier.getConfig();
  return res.json({
    success: true,
    enabled: cfg.enabled,
    botUrl: cfg.botUrl,
    hasApiKey: Boolean(cfg.apiKey),
    mode: cfg.mode,
    targets: cfg.targets,
    personalTargets: cfg.personalTargets,
    groupTargets: cfg.groupTargets,
  });
});

// 5. Daftar Grup WhatsApp (@g.us) yang diikuti Bot
router.get("/whatsapp/groups", async (_req, res) => {
  try {
    const groups = await waNotifier.fetchBotGroups();
    return res.json({ success: true, data: groups });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: `Gagal mengambil daftar grup dari bot WA: ${error.message}`,
    });
  }
});

module.exports = router;
