import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNumber, toJid, jidToNumber } from '../src/phone.js';
import { splitMessage, formatDuration } from '../src/text.js';
import { percentile, Sampler } from '../src/stats.js';
import { loadConfig } from '../src/config.js';

test('normalizeNumber: berbagai format nomor Indonesia', () => {
  assert.equal(normalizeNumber('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeNumber('6281234567890'), '6281234567890');
  assert.equal(normalizeNumber('62081234567890'), '6281234567890'); // 62 + 0 salah ketik
  assert.equal(normalizeNumber('0062 812 3456 7890'), '6281234567890');
  assert.equal(normalizeNumber(6281234567890), '6281234567890');
  assert.equal(normalizeNumber('14155550123'), '14155550123'); // internasional lain dibiarkan
});

test('normalizeNumber: input tidak valid -> null', () => {
  for (const bad of [undefined, null, '', 'abc', '123', '1'.repeat(16)]) assert.equal(normalizeNumber(bad), null);
});

test('toJid & jidToNumber', () => {
  assert.equal(toJid('08123456789'), '628123456789@s.whatsapp.net');
  assert.equal(toJid('0812-3456-7890'), '6281234567890@s.whatsapp.net');
  assert.equal(toJid('+62-812-3456-7890'), '6281234567890@s.whatsapp.net');
  assert.equal(toJid('120363012345678901@g.us'), '120363012345678901@g.us');
  assert.equal(toJid('628123456789-1600000000@g.us'), '628123456789-1600000000@g.us');
  assert.equal(toJid('628123456789-1600000000'), '628123456789-1600000000@g.us');
  assert.equal(toJid('628123456789@s.whatsapp.net'), '628123456789@s.whatsapp.net');
  assert.equal(toJid('bukan nomor'), null);
  assert.equal(jidToNumber('628123456789:12@s.whatsapp.net'), '628123456789');
  assert.equal(jidToNumber('99887766@lid'), null);
  assert.equal(jidToNumber('120363012345678901@g.us'), null);
  assert.equal(jidToNumber(undefined), null);
});

test('splitMessage: pendek tetap satu bagian, panjang dipecah di batas baris', () => {
  assert.deepEqual(splitMessage('halo'), ['halo']);
  assert.deepEqual(splitMessage('   '), []);
  const text = Array.from({ length: 100 }, (_, i) => `baris ${i + 1} ${'x'.repeat(40)}`).join('\n');
  const parts = splitMessage(text, 500);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 500));
  assert.equal(parts.join('\n'), text); // tidak ada baris yang hilang / terpotong
});

test('splitMessage: satu baris sangat panjang dipotong paksa', () => {
  const parts = splitMessage('a'.repeat(1000), 400);
  assert.deepEqual(parts.map((p) => p.length), [400, 400, 200]);
});

test('formatDuration', () => {
  assert.equal(formatDuration(45), '45d');
  assert.equal(formatDuration(125), '2m 5d');
  assert.equal(formatDuration(3700), '1j 1m');
  assert.equal(formatDuration(90000), '1h 1j 0m');
});

test('percentile & Sampler (nearest-rank)', () => {
  const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(sorted, 50), 50);
  assert.equal(percentile(sorted, 95), 95);
  assert.equal(percentile(sorted, 99), 99);
  assert.equal(percentile([], 50), null);
  const s = new Sampler(3);
  [10, 20, 30, 40].forEach((v) => s.add(v));
  s.add(NaN);
  assert.deepEqual(s.summary(), { n: 3, mean: 30, p50: 30, p95: 40, p99: 40, max: 40 });
  assert.equal(new Sampler().summary().n, 0);
});

test('loadConfig: default aman & parsing', () => {
  const c = loadConfig({});
  assert.equal(c.port, 3005);
  assert.equal(c.host, '127.0.0.1');
  assert.deepEqual(c.adminNumbers, []);
  assert.deepEqual(c.corsOrigins, ['http://localhost:3000', 'http://127.0.0.1:3000']);
  const c2 = loadConfig({ ADMIN_NUMBERS: '0812-1111-2222, +62 813 3333 4444 ,xx', PORT: '4000', BACKEND_URL: 'http://x:3001///', API_KEY: ' k ' });
  assert.deepEqual(c2.adminNumbers, ['6281211112222', '6281333334444']);
  assert.equal(c2.port, 4000);
  assert.equal(c2.backendUrl, 'http://x:3001');
  assert.equal(c2.apiKey, 'k');
});
