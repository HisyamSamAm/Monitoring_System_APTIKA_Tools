// Membaca konfigurasi dari environment (.env). Dibuat sebagai fungsi murni supaya mudah dites.
import path from 'node:path';
import { normalizeNumber } from './phone.js';

const toInt = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};
const toList = (value) =>
  String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export function loadConfig(env = process.env) {
  const adminNumbers = toList(env.ADMIN_NUMBERS).map(normalizeNumber).filter(Boolean);

  return {
    port: toInt(env.PORT, 3005),
    // Default hanya menerima koneksi dari komputer yang sama. Ubah ke 0.0.0.0 kalau di-deploy (dan isi API_KEY!).
    host: env.HOST?.trim() || '127.0.0.1',
    backendUrl: (env.BACKEND_URL?.trim() || 'http://127.0.0.1:3001').replace(/\/+$/, ''),
    authDir: path.resolve(env.AUTH_DIR?.trim() || './auth_info'),
    pairingNumber: normalizeNumber(env.WA_PAIRING_NUMBER),
    adminNumbers,
    apiKey: env.API_KEY?.trim() || null,
    backendApiKey: env.BACKEND_API_KEY?.trim() || env.API_KEY?.trim() || null,
    corsOrigins: toList(env.CORS_ORIGIN).length
      ? toList(env.CORS_ORIGIN)
      : ['http://localhost:3000', 'http://127.0.0.1:3000'],
    prefixes: toList(env.COMMAND_PREFIXES).length ? toList(env.COMMAND_PREFIXES) : ['!', '/'],

    // Antrean kirim (anti-ban: jangan menembak puluhan pesan dalam sekejap)
    sendMinDelayMs: toInt(env.SEND_MIN_DELAY_MS, 1200),
    sendJitterMs: toInt(env.SEND_JITTER_MS, 600),
    queueMax: toInt(env.QUEUE_MAX, 1000),
    sendTimeoutMs: toInt(env.SEND_TIMEOUT_MS, 30000),
    connectWaitMs: toInt(env.CONNECT_WAIT_MS, 60000),
    maxMessageLen: toInt(env.MAX_MESSAGE_LEN, 3500),
    maxParts: toInt(env.MAX_PARTS, 20),

    logLevel: env.LOG_LEVEL?.trim() || 'info',
    baileysLogLevel: env.BAILEYS_LOG_LEVEL?.trim() || 'warn',
    reconnectBaseMs: toInt(env.RECONNECT_BASE_MS, 1000),
    reconnectMaxMs: toInt(env.RECONNECT_MAX_MS, 30000),
  };
}
