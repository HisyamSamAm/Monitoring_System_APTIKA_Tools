// API HTTP bot. Kontrak lama dipertahankan: POST /api/send-wa { nomor, pesan } -> dipakai backend & dashboard.
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import { toJid, jidToNumber } from './phone.js';
import { splitMessage } from './text.js';

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

function parseT0(value) {
  if (value === undefined || value === null || value === '') return null;
  const ms = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

const STATUS_BY_CODE = { WA_NOT_CONNECTED: 503, QUEUE_FULL: 503, SEND_FAILED: 502 };

export function createServer({ config, whatsapp, queue, metrics }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-api-key'],
    }),
  );
  app.use(express.json({ limit: '200kb' }));

  const waStatus = () => ({
    state: whatsapp.state,
    connected: whatsapp.ready,
    number: jidToNumber(whatsapp.user?.id),
    hasQr: Boolean(whatsapp.qr),
    queueDepth: queue.depth,
  });

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'aptika-wa-bot', whatsapp: whatsapp.state }));

  // Autentikasi API key (opsional; aktif kalau API_KEY diisi)
  app.use((req, res, next) => {
    if (!config.apiKey) return next();
    const given = req.get('x-api-key') ?? req.query.key ?? '';
    if (crypto.timingSafeEqual(sha(given), sha(config.apiKey))) return next();
    return res.status(401).json({ success: false, error: 'API key tidak valid' });
  });

  app.get('/api/wa/status', (_req, res) => res.json(waStatus()));

  app.get('/api/metrics', (_req, res) =>
    res.json(metrics.snapshot({ whatsapp: waStatus(), queue: { depth: queue.depth, inFlight: queue.inFlight } })),
  );

  // Halaman QR untuk pairing (berguna kalau bot jalan di server tanpa layar)
  app.get('/qr', async (_req, res) => {
    const page = (body) =>
      res.type('html').send(
        `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5">` +
          `<title>Pairing WhatsApp</title><body style="font-family:system-ui;text-align:center;padding:2rem">${body}</body>`,
      );
    if (whatsapp.ready) return page('<h2>✅ WhatsApp sudah terhubung</h2>');
    if (whatsapp.qr) {
      const dataUrl = await QRCode.toDataURL(whatsapp.qr, { margin: 2, width: 320 });
      const code = whatsapp.pairingCode ? `<p>Atau masukkan kode: <b style="font-size:1.6rem">${whatsapp.pairingCode}</b></p>` : '';
      return page(
        `<h2>Scan QR dari WhatsApp &gt; Perangkat tertaut</h2><img alt="QR" src="${dataUrl}">${code}<p>Halaman refresh otomatis.</p>`,
      );
    }
    return page(`<h2>Menunggu QR…</h2><p>Status: ${whatsapp.state}</p>`);
  });

  app.post('/api/send-wa', async (req, res) => {
    const body = req.body ?? {};
    const jid = toJid(body.nomor ?? body.to ?? body.number);
    if (!jid) {
      return res.status(400).json({ success: false, error: 'Field "nomor" tidak valid (contoh: 6281234567890 atau 0812xxxx)' });
    }
    const parts = splitMessage(body.pesan ?? body.message ?? body.text, config.maxMessageLen);
    if (!parts.length) return res.status(400).json({ success: false, error: 'Field "pesan" wajib diisi' });
    if (parts.length > config.maxParts) {
      return res.status(400).json({ success: false, error: `Pesan terlalu panjang (maks ${config.maxParts} bagian)` });
    }
    if (!queue.hasRoom(parts.length)) {
      return res.status(503).json({ success: false, code: 'QUEUE_FULL', error: 'Antrean pesan penuh' });
    }

    const t0 = parseT0(body.t0);
    const jobs = parts.map((text) => queue.enqueue({ jid, text, t0 }));

    if (body.async === true || req.query.async === '1') {
      jobs.forEach((j) => j.catch(() => {}));
      return res.status(202).json({ success: true, status: 'queued', parts: parts.length, queueDepth: queue.depth });
    }

    const settled = Promise.allSettled(jobs);
    const timeout = new Promise((resolve) => setTimeout(() => resolve('timeout'), config.sendTimeoutMs).unref());
    const outcome = await Promise.race([settled, timeout]);

    if (outcome === 'timeout') {
      // Pesan tetap diproses antrean; jangan kirim ulang dari sisi pemanggil.
      return res.status(202).json({ success: true, status: 'queued', parts: parts.length, queueDepth: queue.depth });
    }
    const failed = outcome.find((o) => o.status === 'rejected');
    if (failed) {
      const code = failed.reason?.code ?? 'SEND_FAILED';
      return res.status(STATUS_BY_CODE[code] ?? 502).json({
        success: false,
        code,
        error: failed.reason?.message ?? 'Gagal mengirim pesan',
        sentParts: outcome.filter((o) => o.status === 'fulfilled').length,
        parts: parts.length,
      });
    }
    const infos = outcome.map((o) => o.value);
    return res.json({
      success: true,
      status: 'sent',
      parts: parts.length,
      messageIds: infos.map((i) => i.messageId),
      queueWaitMs: infos[0].queueWaitMs,
      sendMs: infos.reduce((sum, i) => sum + i.sendMs, 0),
    });
  });

  app.use((_req, res) => res.status(404).json({ success: false, error: 'Route tidak ditemukan' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status ?? err.statusCode ?? 500;
    res.status(status).json({ success: false, error: status === 400 ? 'Body JSON tidak valid' : 'Kesalahan server' });
  });

  return app;
}
