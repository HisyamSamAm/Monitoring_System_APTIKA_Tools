// Entry point: WhatsApp (Baileys) + chatbot + gateway notifikasi untuk Monitoring APTIKA.
import 'dotenv/config';
import pino from 'pino';
import qrcodeTerminal from 'qrcode-terminal';
import * as baileysModule from '@whiskeysockets/baileys';

import { loadConfig } from './src/config.js';
import { createLogger } from './src/logger.js';
import { createBot } from './src/bot.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);

const { app, whatsapp, metrics } = createBot({
  config,
  logger,
  baileysLogger: pino({ level: config.baileysLogLevel }),
  normalizeMessageContent: baileysModule.normalizeMessageContent,
  baileys: {
    makeWASocket: baileysModule.makeWASocket ?? baileysModule.default,
    useMultiFileAuthState: baileysModule.useMultiFileAuthState,
    fetchLatestBaileysVersion: baileysModule.fetchLatestBaileysVersion,
    DisconnectReason: baileysModule.DisconnectReason,
    Browsers: baileysModule.Browsers,
  },
});

whatsapp.on('qr', (qr) => {
  logger.info(`Scan QR berikut dari WhatsApp > Perangkat tertaut (atau buka http://localhost:${config.port}/qr):`);
  qrcodeTerminal.generate(qr, { small: true });
});
whatsapp.on('pairing-code', (code) =>
  logger.info(`Kode pairing: ${code} (WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon)`),
);
whatsapp.on('open', (user) => logger.info(`WhatsApp terhubung sebagai ${user?.id ?? '(tidak diketahui)'}`));

const server = app.listen(config.port, config.host, () => {
  logger.info(`WA Bot (Baileys) API aktif di http://${config.host}:${config.port}`);
});
server.on('error', (err) => {
  logger.error(err.code === 'EADDRINUSE' ? `Port ${config.port} sudah dipakai proses lain (bot lama masih jalan?).` : err);
  process.exit(1);
});

if (!config.adminNumbers.length) {
  logger.warn('ADMIN_NUMBERS kosong: chatbot tidak akan membalas siapa pun (API notifikasi tetap jalan).');
}
if (!config.apiKey && config.host !== '127.0.0.1' && config.host !== 'localhost') {
  logger.warn('API_KEY belum diisi padahal HOST bukan localhost — siapa pun di jaringan bisa menyuruh bot mengirim pesan!');
}

const stopCpuSampling = metrics.startCpuSampling();
whatsapp.start().catch((err) => {
  logger.error('Gagal memulai WhatsApp:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => logger.error('unhandledRejection:', err));
process.on('uncaughtException', (err) => {
  logger.error('uncaughtException:', err);
  process.exit(1);
});

async function shutdown(signal) {
  logger.info(`${signal} diterima, mematikan bot...`);
  stopCpuSampling();
  setTimeout(() => process.exit(0), 5000).unref();
  server.close();
  await whatsapp.stop();
  process.exit(0);
}
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
