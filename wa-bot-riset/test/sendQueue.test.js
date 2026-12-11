import test from 'node:test';
import assert from 'node:assert/strict';
import { SendQueue, QueueError } from '../src/sendQueue.js';
import { sleep } from '../testutil/helpers.js';

function clockQueue(overrides = {}) {
  const clock = { t: 1_000_000 };
  const sleeps = [];
  const sent = [];
  const queue = new SendQueue({
    sender: async (jid, text) => {
      sent.push({ jid, text });
      return { id: `id${sent.length}` };
    },
    waitUntilReady: async () => true,
    minDelayMs: 100,
    jitterMs: 0,
    now: () => clock.t,
    sleep: async (ms) => { sleeps.push(ms); clock.t += ms; },
    ...overrides,
  });
  return { queue, clock, sleeps, sent };
}

test('mengirim berurutan dan menjaga jeda minimum antar pesan', async () => {
  const { queue, sleeps, sent } = clockQueue();
  const results = await Promise.all(['a', 'b', 'c'].map((text) => queue.enqueue({ jid: 'j', text })));
  assert.deepEqual(sent.map((s) => s.text), ['a', 'b', 'c']);
  assert.deepEqual(sleeps, [100, 100]); // pesan pertama langsung, sisanya diberi jeda
  assert.deepEqual(results.map((r) => r.messageId), ['id1', 'id2', 'id3']);
  assert.equal(results[0].attempts, 1);
});

test('pesan prioritas disisipkan di depan item biasa (urutan antar-prioritas tetap)', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const order = [];
  const queue = new SendQueue({
    sender: async (_j, text) => { if (text === 'a') await gate; order.push(text); return { id: text }; },
    waitUntilReady: async () => true,
    minDelayMs: 0, jitterMs: 0,
  });
  const jobs = [
    queue.enqueue({ jid: 'j', text: 'a' }),
    queue.enqueue({ jid: 'j', text: 'b' }),
    queue.enqueue({ jid: 'j', text: 'c' }),
    queue.enqueue({ jid: 'j', text: 'p1', priority: true }),
    queue.enqueue({ jid: 'j', text: 'p2', priority: true }),
  ];
  release();
  await Promise.all(jobs);
  assert.deepEqual(order, ['a', 'p1', 'p2', 'b', 'c']);
});

test('retry dengan backoff lalu sukses', async () => {
  let calls = 0;
  const sleeps = [];
  const queue = new SendQueue({
    sender: async () => { calls += 1; if (calls < 3) throw new Error('boom'); return { id: 'ok' }; },
    waitUntilReady: async () => true,
    minDelayMs: 0, jitterMs: 0, retryBaseMs: 50,
    sleep: async (ms) => { sleeps.push(ms); },
  });
  const info = await queue.enqueue({ jid: 'j', text: 't' });
  assert.equal(info.attempts, 3);
  assert.deepEqual(sleeps.filter((s) => s >= 50), [50, 100]);
});

test('gagal permanen -> SEND_FAILED dan onFail dipanggil', async () => {
  const fails = [];
  const queue = new SendQueue({
    sender: async () => { throw new Error('putus'); },
    waitUntilReady: async () => true,
    minDelayMs: 0, jitterMs: 0, retryBaseMs: 1, maxAttempts: 2,
    sleep: async () => {},
    onFail: (f) => fails.push(f),
  });
  await assert.rejects(queue.enqueue({ jid: 'j', text: 't' }), (e) => e instanceof QueueError && e.code === 'SEND_FAILED');
  assert.equal(fails.length, 1);
});

test('WhatsApp tidak terhubung melewati batas tunggu -> WA_NOT_CONNECTED, item lain gagal cepat', async () => {
  const waits = [];
  const queue = new SendQueue({
    sender: async () => ({ id: 'x' }),
    waitUntilReady: async (ms) => { waits.push(ms); await sleep(Math.min(ms, 30)); return false; },
    minDelayMs: 0, jitterMs: 0, connectWaitMs: 40,
  });
  const jobs = [1, 2, 3].map((n) => queue.enqueue({ jid: 'j', text: `m${n}` }));
  const outcomes = await Promise.allSettled(jobs);
  assert.ok(outcomes.every((o) => o.status === 'rejected' && o.reason.code === 'WA_NOT_CONNECTED'));
  // batas tunggu dihitung dari waktu masuk antrean: item belakangan tidak menunggu penuh lagi
  assert.ok(waits[2] <= waits[0]);
});

test('antrean penuh -> QUEUE_FULL', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const queue = new SendQueue({
    sender: async () => { await gate; return { id: 'x' }; },
    waitUntilReady: async () => true,
    minDelayMs: 0, jitterMs: 0, maxQueue: 2,
  });
  const first = queue.enqueue({ jid: 'j', text: '1' }); // langsung diproses (keluar dari antrean)
  const a = queue.enqueue({ jid: 'j', text: '2' });
  const b = queue.enqueue({ jid: 'j', text: '3' });
  await assert.rejects(queue.enqueue({ jid: 'j', text: '4' }), (e) => e.code === 'QUEUE_FULL');
  assert.equal(queue.hasRoom(1), false);
  release();
  await Promise.all([first, a, b]);
});

test('sendTimeoutMs melindungi antrean dari deadlock ketika socket hang, job berikutnya tetap berjalan', async () => {
  let callCount = 0;
  const delivered = [];
  const queue = new SendQueue({
    sender: async (_jid, text) => {
      callCount += 1;
      if (text === 'hang') {
        return new Promise(() => {}); // never resolves
      }
      delivered.push(text);
      return { id: `ok-${callCount}` };
    },
    waitUntilReady: async () => true,
    minDelayMs: 0,
    jitterMs: 0,
    maxAttempts: 1,
    sendTimeoutMs: 40,
  });

  await assert.rejects(
    queue.enqueue({ jid: '6281234567890@s.whatsapp.net', text: 'hang' }),
    (err) => err instanceof QueueError && err.code === 'SEND_FAILED' && /timeout/i.test(err.message)
  );

  const next = await queue.enqueue({ jid: '6281234567890@s.whatsapp.net', text: 'setelah-hang' });
  assert.equal(next.messageId, 'ok-2');
  assert.deepEqual(delivered, ['setelah-hang']);
});
