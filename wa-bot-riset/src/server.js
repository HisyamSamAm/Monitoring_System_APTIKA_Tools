// Server HTTP Express untuk menerima instruksi kirim pesan WA dari backend monitoring.
import crypto from 'node:crypto';
import express from 'express';
import QRCode from 'qrcode';
import { toJid, isGroupJid, jidToNumber } from './phone.js';
import { splitMessage } from './text.js';

function isLoopbackHost(host) {
  const h = String(host || '127.0.0.1').trim().toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || h === '::1';
}

export function verifyApiKey(provided, expected) {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(String(provided)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createServer({ config, whatsapp, queue, metrics }) {
  const app = express();
  app.disable('x-powered-by');

  // Strict CORS: hanya izinkan origin terdaftar di config.corsOrigins, tidak pernah fallback untuk origin asing
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (origin && (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key, Authorization');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // Proteksi API Key dengan timingSafeEqual + fail-closed jika terikat di luar localhost tanpa API_KEY
  const requireApiKey = (req, res, next) => {
    if (!config.apiKey) {
      if (!isLoopbackHost(config.host)) {
        return res.status(503).json({
          ok: false,
          success: false,
          code: 'API_KEY_REQUIRED',
          error: 'API_KEY wajib dikonfigurasi ketika HOST bukan loopback (fail-closed).',
        });
      }
      return next();
    }

    const authHeader = req.headers.authorization;
    const provided =
      req.headers['x-api-key'] ||
      (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null) ||
      (typeof req.query?.key === 'string' ? req.query.key : null);

    if (!verifyApiKey(provided, config.apiKey)) {
      return res.status(401).json({ ok: false, success: false, error: 'API Key tidak valid atau kosong' });
    }
    next();
  };

  // 1. Public Healthcheck (untuk Railway / Docker healthcheck)
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      state: whatsapp.state,
      connected: Boolean(whatsapp.ready),
      queueDepth: queue.depth,
      inFlight: queue.inFlight,
    });
  });

  // 2. Status WA & Pairing Page (/api/wa/status, /api/status, /qr)
  const handleStatus = (_req, res) => {
    res.json({
      ok: true,
      state: whatsapp.state,
      connected: Boolean(whatsapp.ready),
      hasQr: Boolean(whatsapp.qr),
      pairingCode: whatsapp.pairingCode ?? null,
      number: jidToNumber(whatsapp.user?.id),
      queueDepth: queue.depth,
      inFlight: queue.inFlight,
    });
  };

  app.get('/api/wa/status', requireApiKey, handleStatus);
  app.get('/api/status', requireApiKey, handleStatus);

  app.get('/api/metrics', requireApiKey, (_req, res) => {
    res.json(
      metrics.snapshot({
        whatsapp: {
          state: whatsapp.state,
          connected: Boolean(whatsapp.ready),
          number: jidToNumber(whatsapp.user?.id),
        },
        queue: {
          depth: queue.depth,
          inFlight: queue.inFlight,
        },
      })
    );
  });

  app.get('/qr', requireApiKey, async (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (whatsapp.ready) {
      return res.send(
        `<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>WhatsApp sudah terhubung</h2><p>Nomor: ${escapeHtml(jidToNumber(whatsapp.user?.id) || '-')}</p></body></html>`
      );
    }
    if (!whatsapp.qr) {
      return res.send(
        `<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Menunggu QR WhatsApp...</h2><p>Status: ${escapeHtml(whatsapp.state)}</p></body></html>`
      );
    }
    const dataUrl = await QRCode.toDataURL(whatsapp.qr);
    const pairingHtml = whatsapp.pairingCode
      ? `<p>Kode Pairing: <strong>${escapeHtml(whatsapp.pairingCode)}</strong></p>`
      : '';
    return res.send(
      `<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Scan QR WhatsApp</h2><img src="${dataUrl}" alt="QR WhatsApp" />${pairingHtml}</body></html>`
    );
  });

  // 3. Endpoint Daftar Grup WhatsApp (@g.us) yang Diikuti Bot
  app.get('/api/groups', requireApiKey, async (_req, res) => {
    try {
      if (!whatsapp.ready) {
        return res.status(503).json({ ok: false, error: 'WhatsApp belum terhubung' });
      }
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

  // 4. Endpoint Utama Kirim Pesan WA (Pribadi, Grup @g.us, Multi-Target)
  app.post('/api/send-wa', requireApiKey, async (req, res) => {
    try {
      const {
        nomor,
        to,
        target,
        targets,
        pesan,
        message,
        t0 = null,
        async: isAsync = false,
      } = req.body ?? {};

      const rawTargetInput = targets ?? target ?? to ?? nomor;
      const rawText = pesan ?? message;

      if (!rawTargetInput || !rawText || !String(rawText).trim()) {
        return res.status(400).json({
          ok: false,
          success: false,
          error: 'Field "nomor" (atau "to"/"targets") dan "pesan" wajib diisi',
        });
      }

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
          success: false,
          error: `Format nomor pribadi atau JID grup tidak valid: "${rawTargetInput}"`,
        });
      }

      const parts = splitMessage(String(rawText), config.maxMessageLen);
      if (parts.length > config.maxParts) {
        return res.status(400).json({
          ok: false,
          success: false,
          code: 'MESSAGE_TOO_LONG',
          error: `Pesan melebihi batas maksimal ${config.maxParts} bagian.`,
        });
      }

      const totalJobs = jids.length * parts.length;
      if (!queue.hasRoom(totalJobs)) {
        return res.status(429).json({
          ok: false,
          success: false,
          code: 'QUEUE_FULL',
          error: 'Antrean pesan penuh',
        });
      }

      const numericT0 = Number.isFinite(Number(t0)) && Number(t0) > 0 ? Number(t0) : null;

      // Mode Async (202 Accepted)
      if (isAsync) {
        for (const jid of jids) {
          for (const text of parts) {
            queue.enqueue({ jid, text, t0: numericT0, priority: false }).catch(() => {});
          }
        }
        return res.status(202).json({
          ok: true,
          success: true,
          status: 'queued',
          jid: jids[0],
          jids,
          parts: parts.length,
          queuedCount: totalJobs,
        });
      }

      // Mode Sinkron: enque seluruh job, tunggu hingga config.sendTimeoutMs; bila belum selesai -> 202 queued
      const jobPromises = [];
      for (const jid of jids) {
        for (const text of parts) {
          jobPromises.push(queue.enqueue({ jid, text, t0: numericT0, priority: false }));
        }
      }

      const allJobsPromise = Promise.all(jobPromises);
      let syncTimer = null;
      let timedOut = false;

      const settled = await Promise.race([
        allJobsPromise,
        new Promise((resolve) => {
          syncTimer = setTimeout(() => {
            timedOut = true;
            resolve(null);
          }, config.sendTimeoutMs);
        }),
      ]).finally(() => {
        if (syncTimer) clearTimeout(syncTimer);
      });

      if (timedOut) {
        // Jangan biarkan unhandledRejection jika job gagal di latar belakang setelah 202
        allJobsPromise.catch(() => {});
        return res.status(202).json({
          ok: true,
          success: true,
          status: 'queued',
          jid: jids[0],
          jids,
          parts: parts.length,
          queuedCount: totalJobs,
        });
      }

      const messageIds = settled.map((info) => info?.messageId).filter(Boolean);
      const results = jids.map((jid) => {
        const forJid = settled.filter((info) => info?.jid === jid);
        const lastInfo = forJid[forJid.length - 1] ?? null;
        return {
          jid,
          type: isGroupJid(jid) ? 'GROUP' : 'PERSONAL',
          messageId: lastInfo?.messageId ?? null,
          sentAt: lastInfo?.sentAt ?? null,
          sendMs: lastInfo?.sendMs ?? null,
          queueWaitMs: lastInfo?.queueWaitMs ?? null,
        };
      });

      return res.status(200).json({
        ok: true,
        success: true,
        status: 'sent',
        jid: jids[0],
        jids,
        parts: parts.length,
        messageIds,
        results,
      });
    } catch (err) {
      const status =
        err.code === 'QUEUE_FULL'
          ? 429
          : err.code === 'WA_NOT_CONNECTED'
            ? 503
            : err.code === 'SEND_FAILED'
              ? 502
              : 500;
      return res.status(status).json({
        ok: false,
        success: false,
        code: err.code ?? 'SEND_ERROR',
        error: err.message,
      });
    }
  });

  // 404 JSON Handler
  app.use((_req, res) => {
    res.status(404).json({ ok: false, success: false, error: 'Route tidak ditemukan' });
  });

  // Centralized Error Handler (termasuk malformed JSON -> 400)
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ ok: false, success: false, error: 'Format JSON tidak valid' });
    }
    return res.status(err?.status || 500).json({
      ok: false,
      success: false,
      error: 'Terjadi kesalahan internal server bot.',
    });
  });

  return app;
}
