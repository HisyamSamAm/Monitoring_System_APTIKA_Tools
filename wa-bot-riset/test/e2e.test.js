// End-to-end tanpa jaringan: WhatsAppManager ASLI + socket Baileys palsu + backend monitoring palsu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createBot } from '../src/bot.js';
import { loadConfig } from '../src/config.js';
import { makeFakeBaileys, silentLogger, waitFor } from '../testutil/helpers.js';

const ADMIN = '6281234567890';

async function startFakeBackend(apps) {
  const backend = express();
  backend.get('/api/applications/status-bot', (_req, res) => res.json(apps));
  const server = await new Promise((r) => { const s = backend.listen(0, '127.0.0.1', () => r(s)); });
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}

async function startBot(apps) {
  const be = await startFakeBackend(apps);
  const authDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wa-e2e-'));
  const config = loadConfig({
    ADMIN_NUMBERS: ADMIN, BACKEND_URL: be.url, AUTH_DIR: authDir,
    SEND_MIN_DELAY_MS: '0', SEND_JITTER_MS: '0', CONNECT_WAIT_MS: '200', RECONNECT_BASE_MS: '10',
  });
  const { b, sockets } = makeFakeBaileys();
  const bot = createBot({ config, logger: silentLogger, baileysLogger: silentLogger, baileys: b, normalizeMessageContent: (m) => m.ephemeralMessage?.message ?? m });
  const server = await new Promise((r) => { const s = bot.app.listen(0, '127.0.0.1', () => r(s)); });
  await bot.whatsapp.start();
  const sock = sockets[0];
  sock.user = { id: `${ADMIN}:1@s.whatsapp.net` };
  sock.ev.emit('connection.update', { connection: 'open' });
  const incoming = (text, key = { remoteJid: `${ADMIN}@s.whatsapp.net` }, extra = {}) =>
    sock.ev.emit('messages.upsert', { type: 'notify', messages: [{ key: { fromMe: false, id: 'IN' + Math.random(), ...key }, message: { conversation: text }, messageTimestamp: Math.floor(Date.now() / 1000), ...extra }] });
  return {
    bot, sock, incoming, base: `http://127.0.0.1:${server.address().port}`,
    close: async () => { await bot.whatsapp.stop(); await new Promise((r) => server.close(r)); await be.close(); },
  };
}

const APPS = [
  { name: 'Sapawarga', url: 'https://sapawarga.jabarprov.go.id', status: 'ONLINE' },
  { name: 'Sidebar Jabar', url: 'https://sidebar.jabarprov.go.id', status: 'OFFLINE' },
];

test('admin kirim !status -> bot membalas ke chat yang sama dengan data backend', async () => {
  const t = await startBot(APPS);
  t.incoming('!status');
  await waitFor(() => t.sock.sent.length === 1);
  assert.equal(t.sock.sent[0].jid, `${ADMIN}@s.whatsapp.net`);
  assert.match(t.sock.sent[0].text, /Total aplikasi: 2/);
  assert.match(t.sock.sent[0].text, /Offline: 1/);
  await t.close();
});

test('pengirim lewat LID (v7) dikenali lewat remoteJidAlt, balasan dikirim ke JID aslinya (LID)', async () => {
  const t = await startBot(APPS);
  t.incoming('!down', { remoteJid: '99887766@lid', remoteJidAlt: `${ADMIN}@s.whatsapp.net` });
  await waitFor(() => t.sock.sent.length === 1);
  assert.equal(t.sock.sent[0].jid, '99887766@lid');
  assert.match(t.sock.sent[0].text, /Sidebar Jabar/);
  await t.close();
});

test('di grup: pengirim diverifikasi dari participant, balasan ke grup', async () => {
  const t = await startBot(APPS);
  t.incoming('!cek sidebar', { remoteJid: '120363000000000001@g.us', participant: `${ADMIN}@s.whatsapp.net` });
  await waitFor(() => t.sock.sent.length === 1);
  assert.equal(t.sock.sent[0].jid, '120363000000000001@g.us');
  assert.match(t.sock.sent[0].text, /OFFLINE/);
  await t.close();
});

test('nomor tak terdaftar, pesan sendiri, pesan tanpa prefix, broadcast, dan pesan basi diabaikan', async () => {
  const t = await startBot(APPS);
  t.incoming('!status', { remoteJid: '6289999999999@s.whatsapp.net' }); // bukan admin
  t.incoming('!status', { remoteJid: `${ADMIN}@s.whatsapp.net`, fromMe: true });
  t.incoming('status tanpa prefix');
  t.incoming('!status', { remoteJid: 'status@broadcast', participant: `${ADMIN}@s.whatsapp.net` });
  t.incoming('!status', undefined, { messageTimestamp: Math.floor(Date.now() / 1000) - 3600 });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(t.sock.sent.length, 0);
  assert.equal(t.bot.metrics.counters.commands, 0);
  await t.close();
});

test('type != notify (riwayat/append) diabaikan', async () => {
  const t = await startBot(APPS);
  t.sock.ev.emit('messages.upsert', { type: 'append', messages: [{ key: { remoteJid: `${ADMIN}@s.whatsapp.net`, fromMe: false, id: 'X' }, message: { conversation: '!status' }, messageTimestamp: Math.floor(Date.now() / 1000) }] });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(t.sock.sent.length, 0);
  await t.close();
});

test('balasan chatbot didahulukan dari antrean alert yang menumpuk (prioritas)', async () => {
  const t = await startBot(APPS);
  const order = [];
  const origSend = t.sock.sendMessage.bind(t.sock);
  t.sock.sendMessage = async (jid, c) => { await new Promise((r) => setTimeout(r, 15)); order.push(c.text.slice(0, 12)); return origSend(jid, c); };
  const post = (n) => fetch(`${t.base}/api/send-wa`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nomor: '6281111111111', pesan: `ALERT-${n}`, async: true }) });
  await Promise.all([1, 2, 3, 4, 5].map(post));
  t.incoming('!ping');
  await waitFor(() => order.length === 6, 3000);
  assert.ok(order.indexOf('🏓 pong — 05') !== -1 || order.some((o) => o.startsWith('🏓')));
  const pongAt = order.findIndex((o) => o.startsWith('🏓'));
  assert.ok(pongAt < 5, `pong harus mendahului alert terakhir, urutan: ${order.join(' | ')}`);
  await t.close();
});

test('alur lengkap notifikasi: backend -> POST /api/send-wa (dengan t0) -> terkirim -> DELIVERY_ACK -> metrik delay', async () => {
  const t = await startBot(APPS);
  const t0 = Date.now() - 100;
  const res = await fetch(`${t.base}/api/send-wa`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nomor: '081211112222', pesan: '🚨 DOWN', t0 }) });
  const { messageIds } = await res.json();
  assert.equal(res.status, 200);
  assert.equal(t.sock.sent[0].jid, '6281211112222@s.whatsapp.net');

  t.sock.ev.emit('messages.update', [{ key: { id: messageIds[0], fromMe: true, remoteJid: '6281211112222@s.whatsapp.net' }, update: { status: 3 } }]);
  const m = await (await fetch(`${t.base}/api/metrics`)).json();
  assert.equal(m.counters.delivered, 1);
  assert.equal(m.latencyMs.alertDeliveredMs.n, 1);
  assert.ok(m.latencyMs.alertDeliveredMs.p50 >= 100);
  await t.close();
});
