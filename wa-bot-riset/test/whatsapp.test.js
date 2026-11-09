import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { WhatsAppManager } from '../src/whatsapp.js';
import { makeFakeBaileys, silentLogger, sleep, waitFor } from '../testutil/helpers.js';

async function setup(configOverrides = {}) {
  const authDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wa-auth-'));
  await fs.writeFile(path.join(authDir, 'creds.json'), '{}');
  const { b, sockets } = makeFakeBaileys();
  const config = { authDir, pairingNumber: null, reconnectBaseMs: 10, reconnectMaxMs: 40, ...configOverrides };
  const wa = new WhatsAppManager({ config, logger: silentLogger, baileysLogger: silentLogger, baileys: b, random: () => 0 });
  return { wa, sockets, authDir, b };
}

const closeWith = (sock, code) =>
  sock.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: code }, message: `kode ${code}` } } });
const open = (sock) => {
  sock.user = { id: '6281234567890:5@s.whatsapp.net' };
  sock.ev.emit('connection.update', { connection: 'open' });
};

test('alur normal: connecting -> qr -> open, lalu kirim pesan', async () => {
  const { wa, sockets } = await setup();
  const states = [];
  wa.on('state', (s) => states.push(s));
  const qrs = [];
  wa.on('qr', (q) => qrs.push(q));

  await wa.start();
  assert.equal(sockets.length, 1);
  assert.deepEqual(sockets[0].cfg.browser, ['Ubuntu', 'Chrome', '22.04.4']);
  assert.deepEqual(sockets[0].cfg.version, [2, 3000, 1]);
  assert.equal(sockets[0].cfg.syncFullHistory, false);
  assert.equal(sockets[0].cfg.markOnlineOnConnect, false);
  assert.equal('shouldSyncHistoryMessage' in sockets[0].cfg, false); // biarkan default Baileys (dibutuhkan untuk pemetaan LID)

  sockets[0].ev.emit('connection.update', { qr: 'QR-STRING-1' });
  assert.equal(wa.state, 'qr');
  assert.equal(wa.qr, 'QR-STRING-1');
  assert.deepEqual(qrs, ['QR-STRING-1']);
  assert.equal(wa.ready, false);
  await assert.rejects(wa.send('x@s.whatsapp.net', 'hi'), /belum terhubung/);

  open(sockets[0]);
  assert.equal(wa.ready, true);
  assert.equal(wa.qr, null);
  assert.deepEqual(states, ['connecting', 'qr', 'open']);

  const res = await wa.send('628111@s.whatsapp.net', 'halo');
  assert.equal(res.id, 'MSG1');
  assert.deepEqual(sockets[0].sent, [{ jid: '628111@s.whatsapp.net', text: 'halo', id: 'MSG1' }]);
  // getMessage dipakai Baileys untuk retry enkripsi
  assert.deepEqual(await sockets[0].cfg.getMessage({ id: 'MSG1' }), { conversation: 'halo' });
  await wa.stop();
});

test('versi WhatsApp Web gagal diambil -> tetap jalan dengan versi bawaan (tanpa key version)', async () => {
  const { wa, sockets, b } = await setup();
  b.fetchLatestBaileysVersion = async () => { throw new Error('offline'); };
  await wa.start();
  assert.equal('version' in sockets[0].cfg, false);
  await wa.stop();
});

test('waitUntilReady: true saat open, false saat timeout', async () => {
  const { wa, sockets } = await setup();
  await wa.start();
  assert.equal(await wa.waitUntilReady(20), false);
  const pending = wa.waitUntilReady(500);
  setTimeout(() => open(sockets[0]), 20);
  assert.equal(await pending, true);
  assert.equal(await wa.waitUntilReady(0), true); // sudah ready
  await wa.stop();
});

test('putus biasa -> reconnect otomatis dengan socket baru; event socket lama diabaikan', async () => {
  const { wa, sockets } = await setup();
  const received = [];
  wa.on('messages', (e) => received.push(e));
  await wa.start();
  open(sockets[0]);

  closeWith(sockets[0], 428);
  await waitFor(() => sockets.length === 2);
  assert.equal(wa.ready, false);

  sockets[0].ev.emit('messages.upsert', { type: 'notify', messages: [{ id: 'dari-socket-lama' }] });
  sockets[1].ev.emit('messages.upsert', { type: 'notify', messages: [{ id: 'dari-socket-baru' }] });
  assert.equal(received.length, 1);
  assert.equal(received[0].messages[0].id, 'dari-socket-baru');

  open(sockets[1]);
  assert.equal(wa.ready, true);
  await wa.stop();
});

test('backoff naik setiap gagal berturut-turut dan reset setelah open', async () => {
  const { wa, sockets } = await setup();
  await wa.start();
  closeWith(sockets[0], 408);
  await waitFor(() => sockets.length === 2);
  assert.equal(wa.attempt, 1);
  closeWith(sockets[1], 408);
  await waitFor(() => sockets.length === 3);
  assert.equal(wa.attempt, 2);
  open(sockets[2]);
  assert.equal(wa.attempt, 0);
  await wa.stop();
});

test('logout dari HP (401) -> sesi dihapus & QR baru disiapkan', async () => {
  const { wa, sockets, authDir } = await setup();
  await wa.start();
  open(sockets[0]);
  closeWith(sockets[0], 401);
  await waitFor(() => wa.state === 'logged_out');
  await waitFor(() => sockets.length === 2);
  await assert.rejects(fs.access(authDir)); // folder sesi lama terhapus
  await wa.stop();
});

test('sesi dipakai instance lain (440) -> tidak reconnect', async () => {
  const { wa, sockets } = await setup();
  await wa.start();
  open(sockets[0]);
  closeWith(sockets[0], 440);
  await sleep(80);
  assert.equal(wa.state, 'replaced');
  assert.equal(sockets.length, 1);
  await wa.stop();
});

test('ditolak WhatsApp (403) -> tidak reconnect', async () => {
  const { wa, sockets } = await setup();
  await wa.start();
  closeWith(sockets[0], 403);
  await sleep(80);
  assert.equal(wa.state, 'forbidden');
  assert.equal(sockets.length, 1);
  await wa.stop();
});

test('restartRequired (515) setelah pairing -> reconnect segera', async () => {
  const { wa, sockets } = await setup({ reconnectBaseMs: 5000 }); // backoff besar, tapi 515 harus tetap cepat
  await wa.start();
  closeWith(sockets[0], 515);
  await waitFor(() => sockets.length === 2, 500);
  await wa.stop();
});

test('badSession berulang 3x -> sesi dihapus', async () => {
  const { wa, sockets, authDir } = await setup();
  await wa.start();
  for (let i = 0; i < 3; i += 1) {
    closeWith(sockets[i], 500);
    await waitFor(() => sockets.length === i + 2);
  }
  await assert.rejects(fs.access(authDir));
  await wa.stop();
});

test('pairing code diminta sekali saat QR muncul bila WA_PAIRING_NUMBER diisi', async () => {
  const { wa, sockets } = await setup({ pairingNumber: '6281234567890' });
  const codes = [];
  wa.on('pairing-code', (c) => codes.push(c));
  await wa.start();
  sockets[0].ev.emit('connection.update', { qr: 'qr1' });
  sockets[0].ev.emit('connection.update', { qr: 'qr2' });
  await waitFor(() => codes.length === 1);
  assert.deepEqual(sockets[0].pairingRequests, ['6281234567890']);
  assert.equal(wa.pairingCode, 'ABCD1234');
  await sleep(20);
  assert.equal(sockets[0].pairingRequests.length, 1);
  await wa.stop();
});

test('messages.update diteruskan; stop() mematikan socket tanpa reconnect', async () => {
  const { wa, sockets } = await setup();
  const updates = [];
  wa.on('message-updates', (u) => updates.push(u));
  await wa.start();
  sockets[0].ev.emit('messages.update', [{ key: { id: 'A', fromMe: true }, update: { status: 3 } }]);
  assert.equal(updates.length, 1);

  await wa.stop();
  assert.equal(sockets[0].ended, true);
  closeWith(sockets[0], 428);
  await sleep(60);
  assert.equal(sockets.length, 1);
  assert.equal(wa.state, 'stopped');
});

test('resolvePN memakai pemetaan LID Baileys', async () => {
  const { wa, sockets } = await setup();
  await wa.start();
  sockets[0].signalRepository.lidMapping.getPNForLID = async (lid) => (lid === '111@lid' ? '628123@s.whatsapp.net' : null);
  assert.equal(await wa.resolvePN('111@lid'), '628123@s.whatsapp.net');
  assert.equal(await wa.resolvePN('999@lid'), null);
  await wa.stop();
});
