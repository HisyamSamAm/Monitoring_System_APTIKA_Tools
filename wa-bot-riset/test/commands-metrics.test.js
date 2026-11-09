import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, createCommands } from '../src/commands.js';
import { extractText, resolveSenderNumber, timestampToMillis } from '../src/messages.js';
import { Metrics } from '../src/metrics.js';
import { createBackendClient } from '../src/backendClient.js';

const APPS = [
  { name: 'Sapawarga', url: 'https://sapawarga.jabarprov.go.id', status: 'ONLINE' },
  { name: 'Sidebar Jabar', url: 'https://sidebar.jabarprov.go.id', status: 'OFFLINE' },
  { name: 'Smart Jabar', url: 'https://smart.jabarprov.go.id', status: 'WARNING' },
  { name: 'SIAP', url: 'https://siap.jabarprov.go.id', status: 'offline' },
  { name: 'Baru', url: 'https://baru.example', status: null },
];
const fixedNow = () => new Date('2026-11-05T07:05:09Z'); // 14.05.09 WIB

function commandsWith(apps = APPS, extra = {}) {
  return createCommands({ backend: { getApplications: async () => apps.map((a) => ({ ...a })) }, adminNumbers: ['6281234567890'], now: fixedNow, ...extra });
}

test('parseCommand', () => {
  assert.deepEqual(parseCommand('!status'), { name: 'status', args: '' });
  assert.deepEqual(parseCommand('  /CEK  sapa warga '), { name: 'cek', args: 'sapa warga' });
  assert.equal(parseCommand('status'), null);
  assert.equal(parseCommand('! '), null);
  assert.equal(parseCommand('halo !status'), null);
  assert.deepEqual(parseCommand('#help', ['#']), { name: 'help', args: '' });
});

test('isAuthorized hanya untuk ADMIN_NUMBERS', () => {
  const c = commandsWith();
  assert.equal(c.isAuthorized('6281234567890'), true);
  assert.equal(c.isAuthorized('6280000000000'), false);
  assert.equal(c.isAuthorized(null), false);
  assert.equal(commandsWith(APPS, { adminNumbers: [] }).isAuthorized('6281234567890'), false);
});

test('!status menghitung per status (tidak peka huruf besar/kecil) dan menandai yang belum dicek', async () => {
  const text = await commandsWith().run({ name: 'status', args: '' });
  assert.match(text, /Total aplikasi: 5/);
  assert.match(text, /Online: 1/);
  assert.match(text, /Warning: 1/);
  assert.match(text, /Offline: 2/);
  assert.match(text, /Belum dicek: 1/);
  assert.match(text, /05 Nov 2026 14\.05\.09 WIB/);
});

test('!down, !warning, alias, dan daftar kosong', async () => {
  const c = commandsWith();
  const down = await c.run({ name: 'down', args: '' });
  assert.match(down, /OFFLINE\* \(2\)/);
  assert.match(down, /1\. SIAP[\s\S]*2\. Sidebar Jabar/); // terurut nama
  assert.match(await c.run({ name: 'mati', args: '' }), /OFFLINE\* \(2\)/);
  assert.match(await c.run({ name: 'warning', args: '' }), /Smart Jabar/);
  assert.match(await commandsWith([APPS[0]]).run({ name: 'down', args: '' }), /Tidak ada/);
});

test('!down memotong daftar panjang', async () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ name: `App ${String(i).padStart(2, '0')}`, url: `https://a${i}.id`, status: 'OFFLINE' }));
  const text = await commandsWith(many).run({ name: 'down', args: '' });
  assert.match(text, /\(60\)/);
  assert.match(text, /dan 20 lainnya/);
});

test('!cek mencari berdasarkan nama atau url', async () => {
  const c = commandsWith();
  assert.match(await c.run({ name: 'cek', args: 'sidebar' }), /Sidebar Jabar\* — OFFLINE/);
  assert.match(await c.run({ name: 'cek', args: 'smart.jabarprov' }), /Smart Jabar/);
  assert.match(await c.run({ name: 'cek', args: 'tidakada' }), /Tidak ada aplikasi yang cocok/);
  assert.match(await c.run({ name: 'cek', args: '' }), /Format:/);
  assert.match(await c.run({ name: 'cek', args: 'jabar' }), /Sidebar Jabar[\s\S]*Smart Jabar/);
});

test('!info, !help, !ping, perintah tak dikenal', async () => {
  const c = commandsWith(APPS, { getBotInfo: () => ({ whatsappState: 'open', uptimeSec: 3700, rssMB: 88.4, cpuPercent: 1.2, queueDepth: 3, sent: 10, failed: 1 }) });
  const info = await c.run({ name: 'info', args: '' });
  assert.match(info, /Koneksi WA: open/);
  assert.match(info, /88\.4 MB/);
  assert.match(info, /Antrean kirim: 3/);
  assert.match(await c.run({ name: 'help', args: '' }), /!status/);
  assert.match(await c.run({ name: 'ping', args: '' }), /pong/);
  assert.match(await c.run({ name: 'asdf', args: '' }), /tidak dikenal/);
});

test('backend error -> pesan ramah, bot tidak crash', async () => {
  const c = createCommands({ backend: { getApplications: async () => { throw new Error('ECONNREFUSED'); } }, adminNumbers: [] });
  assert.match(await c.run({ name: 'status', args: '' }), /Tidak bisa mengambil data.*ECONNREFUSED/);
});

test('backendClient: sukses, HTTP error, format salah', async () => {
  const mk = (res) => createBackendClient({ baseUrl: 'http://b:3001', fetchImpl: async (url) => { mk.url = url; return res; } });
  const ok = mk({ ok: true, json: async () => APPS });
  assert.equal((await ok.getApplications()).length, 5);
  assert.equal(mk.url, 'http://b:3001/api/applications/status-bot');
  await assert.rejects(mk({ ok: false, status: 500 }).getApplications(), /HTTP 500/);
  await assert.rejects(mk({ ok: true, json: async () => ({ x: 1 }) }).getApplications(), /format/);
});

test('extractText: conversation, extendedText, caption, dan dibuka bungkusnya', () => {
  assert.equal(extractText({ conversation: '!status' }), '!status');
  assert.equal(extractText({ extendedTextMessage: { text: '!down' } }), '!down');
  assert.equal(extractText({ imageMessage: { caption: '!cek x' } }), '!cek x');
  assert.equal(extractText({ stickerMessage: {} }), '');
  const unwrap = (m) => m.ephemeralMessage?.message ?? m;
  assert.equal(extractText({ ephemeralMessage: { message: { conversation: '!ping' } } }, unwrap), '!ping');
});

test('timestampToMillis menerima number dan objek Long', () => {
  assert.equal(timestampToMillis(1700000000), 1700000000000);
  assert.equal(timestampToMillis({ toNumber: () => 1700000000 }), 1700000000000);
  assert.equal(timestampToMillis(undefined), null);
  assert.equal(timestampToMillis(0), null);
});

test('resolveSenderNumber: DM, DM berbasis LID (Alt & lookup), grup', async () => {
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '6281234567890@s.whatsapp.net' } }), '6281234567890');
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '111@lid', remoteJidAlt: '6281234567890@s.whatsapp.net' } }), '6281234567890');
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '111@lid' } }, async () => '6281234567890@s.whatsapp.net'), '6281234567890');
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '111@lid' } }), null);
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '1203@g.us', participant: '222@lid', participantAlt: '6285555@s.whatsapp.net' } }), '6285555');
  assert.equal(await resolveSenderNumber({ key: { remoteJid: '1203@g.us', participant: '6286666:3@s.whatsapp.net' } }), '6286666');
});

test('Metrics: alert delay (t0 -> terkirim -> delivery ack), abaikan update yang bukan DELIVERY_ACK', () => {
  let clock = 10_000;
  const m = new Metrics({ now: () => clock });
  m.recordSent({ messageId: 'A', sentAt: 10_400, queueWaitMs: 5, sendMs: 40, t0: 10_000 });
  m.recordSent({ messageId: 'B', sentAt: 10_500, queueWaitMs: 7, sendMs: 60, t0: null });

  m.recordUpdate({ key: { id: 'A', fromMe: true }, update: { status: 2 } }); // SERVER_ACK -> diabaikan
  m.recordUpdate({ key: { id: 'A', fromMe: false }, update: { status: 3 } }); // bukan pesan kita
  m.recordUpdate({ key: { id: 'ZZZ', fromMe: true }, update: { status: 3 } }); // tidak dikenal
  clock = 11_000;
  m.recordUpdate({ key: { id: 'A', fromMe: true }, update: { status: 3 } });
  m.recordUpdate({ key: { id: 'A', fromMe: true }, update: { status: 4 } }); // sudah dihitung -> tidak dobel

  const s = m.snapshot();
  assert.equal(s.counters.sent, 2);
  assert.equal(s.counters.delivered, 1);
  assert.equal(s.latencyMs.alertSentMs.p50, 400);
  assert.equal(s.latencyMs.deliveryMs.p50, 600); // 11000 - 10400
  assert.equal(s.latencyMs.alertDeliveredMs.p50, 1000); // 11000 - t0
  assert.equal(s.latencyMs.queueWaitMs.n, 2);
  assert.ok(s.process.rssMB > 0);
  m.recordFailed();
  assert.equal(m.snapshot().counters.failed, 1);
});

test('Metrics: tracking dibatasi agar memori tidak membengkak', () => {
  const m = new Metrics({ trackMax: 3 });
  for (let i = 0; i < 10; i += 1) m.recordSent({ messageId: `m${i}`, sentAt: i, queueWaitMs: 0, sendMs: 0, t0: null });
  assert.equal(m.tracked.size, 3);
});
