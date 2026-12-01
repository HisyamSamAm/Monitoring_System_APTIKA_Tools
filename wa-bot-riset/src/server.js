// Server HTTP Express untuk menerima instruksi kirim pesan WA dari backend monitoring.
import express from 'express';
import { toJid, isGroupJid } from './phone.js';
import { splitMessage } from './text.js';

export function createServer({ config, whatsapp, queue, metrics }) {
  const app = express();

  // Middleware CORS sederhana sesuai config.corsOrigins
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    } else if (config.corsOrigins.length) {
      res.setHeader('Access-Control-Allow-Origin', config.corsOrigins[0]);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Middleware proteksi API Key (bila config.apiKey diatur di .env)
  const requireApiKey = (req, res, next) => {
    if (!config.apiKey) return next();
    const provided =
      req.headers['x-api-key'] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : null);
    if (provided !== config.apiKey) {
      return res.status(401).json({ ok: false, error: 'API Key tidak valid atau kosong' });
    }
    next();
  };

  // 1. Healthcheck & Status Bot
  app.get('/health', (req, res) => {
    res.json({
      ok: true,
      state: whatsapp.state,
      queueDepth: queue.depth,
      inFlight: queue.inFlight,
    });
  });

  app.get('/api/status', requireApiKey, (req, res) => {
    res.json({
      ok: true,
      state: whatsapp.state,
      queueDepth: queue.depth,
      inFlight: queue.inFlight,
      ...metrics.snapshot(),
    });
  });

  app.get('/api/metrics', requireApiKey, (req, res) => {
    res.json(
      metrics.snapshot({
        whatsappState: whatsapp.state,
        queueDepth: queue.depth,
        inFlight: queue.inFlight,
      })
    );
  });

  // 2. Endpoint Daftar Grup WhatsApp (@g.us) yang Diikuti Bot
  app.get('/api/groups', requireApiKey, async (req, res) => {
    try {
      let groups = [];
      if (typeof whatsapp.getGroups === 'function') {
        groups = await whatsapp.getGroups();
      } else if (whatsapp.sock && typeof whatsapp.sock.groupFetchAllParticipating === 'function') {
        const raw = await whatsapp.sock.groupFetchAllParticipating();
        groups = Object.values(raw).map((g) => ({
          id: g.id,
          subject: g.subject,
          participantsCount: g.participants?.length ?? 0,
        }));
      } else {
        return res.status(503).json({ ok: false, error: 'WhatsApp belum terhubung' });
      }
      return res.json(groups);
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  // 3. Endpoint Utama Kirim Pesan WA (Mendukung Chat Pribadi, Grup @g.us, maupun Multi-Target)
  app.post('/api/send-wa', requireApiKey, async (req, res) => {
    try {
      const {
        nomor,
        target,
        targets,
        pesan,
        message,
        t0 = null,
        async: isAsync = false,
      } = req.body ?? {};

      const rawTargetInput = targets ?? target ?? nomor;
      const rawText = pesan ?? message;

      if (!rawTargetInput || !rawText || !String(rawText).trim()) {
        return res.status(400).json({
          ok: false,
          error: 'Field "nomor" (atau "targets") dan "pesan" wajib diisi',
        });
      }

      // Pecah bila pengguna mengirim beberapa target sekaligus (dipisah koma / baris baru / array)
      const rawList = Array.isArray(rawTargetInput)
        ? rawTargetInput
        : String(rawTargetInput)
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean);

      const jids = [...new Set(rawList.map((item) => toJid(item)).filter(Boolean))];
      if (jids.length === 0) {
        return res.status(400).json({
          ok: false,
          error: `Format nomor pribadi atau JID grup tidak valid: "${rawTargetInput}"`,
        });
      }

      // Potong pesan bila melebihi batas maxMessageLen
      const parts = splitMessage(String(rawText), config.maxMessageLen).slice(0, config.maxParts);
      const totalJobs = jids.length * parts.length;

      if (!queue.hasRoom(totalJobs)) {
        return res.status(429).json({
          ok: false,
          code: 'QUEUE_FULL',
          error: 'Antrean pesan penuh',
        });
      }

      const numericT0 = Number.isFinite(Number(t0)) && Number(t0) > 0 ? Number(t0) : null;

      // Mode Async (202 Accepted): masukkan ke antrean dan langsung balas HTTP 202
      if (isAsync) {
        for (const jid of jids) {
          for (const text of parts) {
            queue.enqueue({ jid, text, t0: numericT0, priority: false }).catch(() => {});
          }
        }
        return res.status(202).json({
          ok: true,
          status: 'QUEUED',
          jid: jids[0],
          jids,
          queuedCount: totalJobs,
        });
      }

      // Mode Sinkron (200 OK): tunggu sampai pesan terkirim ke seluruh JID tujuan
      const results = [];
      for (const jid of jids) {
        let lastInfo = null;
        for (const text of parts) {
          lastInfo = await queue.enqueue({ jid, text, t0: numericT0, priority: false });
        }
        results.push({
          jid,
          type: isGroupJid(jid) ? 'GROUP' : 'PERSONAL',
          messageId: lastInfo?.messageId ?? null,
          sentAt: lastInfo?.sentAt ?? null,
          sendMs: lastInfo?.sendMs ?? null,
          queueWaitMs: lastInfo?.queueWaitMs ?? null,
        });
      }

      return res.status(200).json({
        ok: true,
        status: 'SENT',
        jid: jids[0],
        jids,
        results,
      });
    } catch (err) {
      const status =
        err.code === 'QUEUE_FULL'
          ? 429
          : err.code === 'WA_NOT_CONNECTED'
          ? 503
          : 500;
      return res.status(status).json({
        ok: false,
        code: err.code ?? 'SEND_ERROR',
        error: err.message,
      });
    }
  });

  return app;
}