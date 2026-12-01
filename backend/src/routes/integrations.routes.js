const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const { createWhatsAppNotifier } = require('../notifier/whatsappNotifier');

const waNotifier = createWhatsAppNotifier();

// 1. Endpoint Uji Koneksi SMTP Email
router.post('/test-smtp', async (req, res) => {
  const { host, port, user, pass } = req.body;
  try {
    const start = Date.now();
    
    // Inisialisasi transporter email
    const transporter = nodemailer.createTransport({
      host: host,
      port: parseInt(port),
      secure: port === '465', // true jika port 465, false untuk 587/25
      auth: { user, pass }
    });

    // Verifikasi koneksi ke server Jabar Gov
    await transporter.verify();
    
    const latencyMs = Date.now() - start;
    res.json({ success: true, latencyMs, message: `SMTP Berhasil terhubung (${latencyMs}ms)` });
  } catch (error) {
    res.status(500).json({ success: false, latencyMs: 0, message: `SMTP Gagal: Akses Ditolak atau Timeout` });
  }
});

// 2. Endpoint Uji Koneksi Webhook Pusdatin
router.post('/test-webhook', async (req, res) => {
  const { url } = req.body;
  try {
    const start = Date.now();
    
    // Tembak URL tujuan dengan payload dummy
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'test_connection', message: 'Ping dari Sistem Monitoring APTIKA' })
    });

    const latencyMs = Date.now() - start;
    
    if (response.ok) {
      res.json({ success: true, latencyMs, message: `Webhook Merespons OK (${latencyMs}ms)` });
    } else {
      res.status(response.status).json({ success: false, latencyMs, message: `Webhook Error: Status ${response.status}` });
    }
  } catch (error) {
    res.status(500).json({ success: false, latencyMs: 0, message: `Gagal menjangkau URL Webhook` });
  }
});

// 3. Endpoint Uji Koneksi WhatsApp Baileys (Bisa ke Nomor Pribadi, Grup @g.us, atau Keduanya)
router.post('/test-whatsapp', async (req, res) => {
  const { target, targets, message } = req.body;
  const start = Date.now();
  try {
    const results = await waNotifier.sendTestMessage({
      targets: targets || target, // Jika kosong, otomatis memakai WA_ALERT_TARGETS dari .env
      message,
    });

    const latencyMs = Date.now() - start;
    const allOk = results.every((r) => r.ok);
    const successCount = results.filter((r) => r.ok).length;

    if (allOk) {
      res.json({
        success: true,
        latencyMs,
        message: `WhatsApp berhasil dikirim ke ${successCount} tujuan (${latencyMs}ms)`,
        results,
      });
    } else {
      res.status(502).json({
        success: false,
        latencyMs,
        message: `Sebagian/seluruh pesan gagal terkirim (${successCount}/${results.length} berhasil)`,
        results,
      });
    }
  } catch (error) {
    const latencyMs = Date.now() - start;
    res.status(500).json({
      success: false,
      latencyMs,
      message: `WhatsApp Gagal: ${error.message}`,
    });
  }
});

// 4. Endpoint Cek Konfigurasi Target WhatsApp Aktif (Grup & Pribadi)
router.get('/whatsapp/config', (req, res) => {
  const cfg = waNotifier.getConfig();
  res.json({
    success: true,
    enabled: cfg.enabled,
    botUrl: cfg.botUrl,
    mode: cfg.mode,
    targets: cfg.targets,
    personalTargets: cfg.personalTargets,
    groupTargets: cfg.groupTargets,
  });
});

// 5. Endpoint Ambil Daftar Grup (@g.us) yang Diikuti Bot Baileys
router.get('/whatsapp/groups', async (req, res) => {
  try {
    const groups = await waNotifier.fetchBotGroups();
    res.json({ success: true, data: groups });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: `Gagal mengambil daftar grup dari bot WA: ${error.message}`,
    });
  }
});

module.exports = router;