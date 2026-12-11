import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from '../src/server.js';
import { SendQueue } from '../src/sendQueue.js';
import { Metrics } from '../src/metrics.js';
import { loadConfig } from '../src/config.js';
import { sleep } from '../testutil/helpers.js';

async function startApp({ ready = true, sendDelayMs = 0, env = {}, sendFails = false } = {}) {
  const config = loadConfig({ SEND_MIN_DELAY_MS: '0', SEND_JITTER_MS: '0', CONNECT_WAIT_MS: '50', ...env });
  const sent = [];
  const whatsapp = Object.assign(new EventEmitter(), {
    state: ready ? 'open' : 'closed',
    ready,
    user: { id: '6281234567890:5@s.whatsapp.net' },
    qr: null,
    pairingCode: null,
    waitUntilReady: async (ms) => { if (!whatsapp.ready) await sleep(Math.min(ms, 10)); return whatsapp.ready; },
    send: async (jid, text) => {
      if (sendDelayMs) await sleep(sendDelayMs);
      if (sendFails) throw new Error('socket error');
      sent.push({ jid, text });
      return { id: `ID${sent.length}` };
    },
  });
  const metrics = new Metrics();
  const queue = new SendQueue({
    sender: (jid, text) => whatsapp.send(jid, text),
    waitUntilReady: (ms) => whatsapp.waitUntilReady(ms),
    minDelayMs: 0, jitterMs: 0, retryBaseMs: 1, maxAttempts: 2,
    connectWaitMs: config.connectWaitMs,
    sleep: async () => {},
    onSent: (i) => metrics.recordSent(i),
    onFail: () => metrics.recordFailed(),
  });
  const app = createServer({ config, whatsapp, queue, metrics });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, { headers = {}, path = '/api/send-wa', raw } = {}) =>
    fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: raw ?? JSON.stringify(body) });
  return { base, post, sent, whatsapp, metrics, queue, close: () => new Promise((r) => server.close(r)) };
}

test('POST /api/send-wa: kontrak lama { nomor, pesan } -> terkirim', async () => {
  const t = await startApp();
  const res = await t.post({ nomor: '0812-3456-7890', pesan: '🚨 tes' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.status, 'sent');
  assert.deepEqual(body.messageIds, ['ID1']);
  assert.deepEqual(t.sent, [{ jid: '6281234567890@s.whatsapp.net', text: '🚨 tes' }]);
  await t.close();
});

test('mengirim ke grup & menerima field alias (to/message)', async () => {
  const t = await startApp();
  const res = await t.post({ to: '120363012345678901@g.us', message: 'halo grup' });
  assert.equal(res.status, 200);
  assert.equal(t.sent[0].jid, '120363012345678901@g.us');
  await t.close();
});

test('validasi: nomor salah, pesan kosong, JSON rusak -> 400', async () => {
  const t = await startApp();
  assert.equal((await t.post({ nomor: 'abc', pesan: 'x' })).status, 400);
  assert.equal((await t.post({ nomor: '081234567890', pesan: '   ' })).status, 400);
  assert.equal((await t.post({ nomor: '081234567890' })).status, 400);
  const bad = await t.post(null, { raw: '{bukan json' });
  assert.equal(bad.status, 400);
  assert.equal(t.sent.length, 0);
  await t.close();
});

test('pesan panjang dipecah beberapa bagian dan terkirim berurutan', async () => {
  const t = await startApp();
  const text = Array.from({ length: 200 }, (_, i) => `${i + 1}. Aplikasi nomor ${i + 1} https://contoh.go.id/${i + 1}`).join('\n');
  const res = await t.post({ nomor: '081234567890', pesan: text });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.ok(body.parts > 1);
  assert.equal(t.sent.length, body.parts);
  assert.equal(t.sent.map((s) => s.text).join('\n'), text);
  await t.close();
});

test('terlalu panjang (> MAX_PARTS) ditolak', async () => {
  const t = await startApp({ env: { MAX_MESSAGE_LEN: '100', MAX_PARTS: '2' } });
  const res = await t.post({ nomor: '081234567890', pesan: 'x'.repeat(500) });
  assert.equal(res.status, 400);
  await t.close();
});

test('WhatsApp belum terhubung -> 503 WA_NOT_CONNECTED', async () => {
  const t = await startApp({ ready: false });
  const res = await t.post({ nomor: '081234567890', pesan: 'x' });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'WA_NOT_CONNECTED');
  await t.close();
});

test('gagal kirim -> 502 SEND_FAILED', async () => {
  const t = await startApp({ sendFails: true });
  const res = await t.post({ nomor: '081234567890', pesan: 'x' });
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, 'SEND_FAILED');
  await t.close();
});

test('mode async -> 202 langsung; timeout sinkron -> 202 (pesan tetap diproses)', async () => {
  const t = await startApp({ sendDelayMs: 80 });
  const a = await t.post({ nomor: '081234567890', pesan: 'a', async: true });
  assert.equal(a.status, 202);
  assert.equal((await a.json()).status, 'queued');
  await waitUntil(() => t.sent.length === 1);
  await t.close();

  const slow = await startApp({ sendDelayMs: 100, env: { SEND_TIMEOUT_MS: '20' } });
  const res = await slow.post({ nomor: '081234567890', pesan: 'lambat' });
  assert.equal(res.status, 202);
  await waitUntil(() => slow.sent.length === 1);
  await slow.close();
});

async function waitUntil(fn, ms = 1000) {
  const start = Date.now();
  while (Date.now() - start < ms) { if (fn()) return; await sleep(5); }
  throw new Error('timeout menunggu kondisi');
}

test('field t0 dari backend menghasilkan metrik delay alerting', async () => {
  const t = await startApp();
  await t.post({ nomor: '081234567890', pesan: 'down!', t0: Date.now() - 250 });
  const m = await (await fetch(`${t.base}/api/metrics`)).json();
  assert.equal(m.counters.sent, 1);
  assert.equal(m.latencyMs.alertSentMs.n, 1);
  assert.ok(m.latencyMs.alertSentMs.p50 >= 250);
  assert.equal(m.whatsapp.connected, true);
  assert.equal(m.queue.depth, 0);
  assert.ok(m.process.rssMB > 0);
  await t.close();
});

test('API key: wajib bila diisi, /health tetap terbuka', async () => {
  const t = await startApp({ env: { API_KEY: 'rahasia' } });
  assert.equal((await fetch(`${t.base}/health`)).status, 200);
  assert.equal((await t.post({ nomor: '081234567890', pesan: 'x' })).status, 401);
  assert.equal((await t.post({ nomor: '081234567890', pesan: 'x' }, { headers: { 'x-api-key': 'salah' } })).status, 401);
  assert.equal((await t.post({ nomor: '081234567890', pesan: 'x' }, { headers: { 'x-api-key': 'rahasia' } })).status, 200);
  assert.equal((await fetch(`${t.base}/api/wa/status?key=rahasia`)).status, 200);
  await t.close();
});

test('fail-closed: HOST non-loopback (0.0.0.0) tanpa API_KEY menolak request /api/*', async () => {
  const t = await startApp({ env: { HOST: '0.0.0.0', API_KEY: '' } });
  const res = await t.post({ nomor: '081234567890', pesan: 'x' });
  assert.equal(res.status, 503);
  await t.close();
});

test('CORS: hanya origin dashboard yang diizinkan', async () => {
  const t = await startApp();
  const ok = await fetch(`${t.base}/api/wa/status`, { headers: { Origin: 'http://localhost:3000' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  const other = await fetch(`${t.base}/api/wa/status`, { headers: { Origin: 'https://situs-jahat.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  const pre = await fetch(`${t.base}/api/send-wa`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
  });
  assert.ok(pre.status === 204 || pre.status === 200);
  await t.close();
});

test('status WA & halaman /qr', async () => {
  const t = await startApp({ ready: false });
  t.whatsapp.state = 'qr';
  t.whatsapp.qr = '2@abc,def,ghi';
  t.whatsapp.pairingCode = 'ABCD1234';
  const st = await (await fetch(`${t.base}/api/wa/status`)).json();
  assert.deepEqual({ state: st.state, connected: st.connected, hasQr: st.hasQr, number: st.number }, { state: 'qr', connected: false, hasQr: true, number: '6281234567890' });
  const html = await (await fetch(`${t.base}/qr`)).text();
  assert.match(html, /data:image\/png;base64,/);
  assert.match(html, /ABCD1234/);
  t.whatsapp.ready = true;
  t.whatsapp.state = 'open';
  assert.match(await (await fetch(`${t.base}/qr`)).text(), /sudah terhubung/);
  assert.equal((await fetch(`${t.base}/tidak-ada`)).status, 404);
  await t.close();
});
