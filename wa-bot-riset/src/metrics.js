// Metrik runtime bot — dirancang sejalan dengan titik ukur di proposal:
//   A = CPU/RAM proses bot, B = t0 (gangguan terdeteksi, dikirim backend via field "t0"),
//   C = t1 (pesan diterima di gawai; didekati dengan delivery receipt DELIVERY_ACK dari WhatsApp).
import { Sampler } from './stats.js';

const DELIVERY_ACK = 3; // proto.WebMessageInfo.Status.DELIVERY_ACK

export class Metrics {
  constructor({ now = Date.now, trackMax = 5000 } = {}) {
    this.now = now;
    this.startedAt = now();
    this.trackMax = trackMax;
    this.counters = { sent: 0, failed: 0, delivered: 0, commands: 0 };
    this.samples = {
      queueWaitMs: new Sampler(), // menunggu giliran di antrean
      sendMs: new Sampler(), // sendMessage() sampai diterima server WhatsApp
      deliveryMs: new Sampler(), // terkirim -> DELIVERY_ACK dari gawai
      alertSentMs: new Sampler(), // t0 -> terkirim ke server WA (butuh field t0)
      alertDeliveredMs: new Sampler(), // t0 -> DELIVERY_ACK  (= delay alerting, t1 - t0)
    };
    this.tracked = new Map();
    this.cpuPercent = 0;
    this.lastCpu = null;
  }

  recordSent(info) {
    this.counters.sent += 1;
    this.samples.queueWaitMs.add(info.queueWaitMs);
    this.samples.sendMs.add(info.sendMs);
    if (info.t0) this.samples.alertSentMs.add(info.sentAt - info.t0);
    if (info.messageId) {
      this.tracked.set(info.messageId, { sentAt: info.sentAt, t0: info.t0, delivered: false });
      while (this.tracked.size > this.trackMax) this.tracked.delete(this.tracked.keys().next().value);
    }
  }

  recordFailed() {
    this.counters.failed += 1;
  }

  /** Dipanggil untuk tiap item event messages.update dari Baileys. */
  recordUpdate(update) {
    if (!update?.key?.fromMe) return;
    if ((update.update?.status ?? 0) < DELIVERY_ACK) return;
    const t = this.tracked.get(update.key.id);
    if (!t || t.delivered) return;
    t.delivered = true;
    const at = this.now();
    this.counters.delivered += 1;
    this.samples.deliveryMs.add(at - t.sentAt);
    if (t.t0) this.samples.alertDeliveredMs.add(at - t.t0);
  }

  sampleCpu() {
    const t = process.hrtime.bigint();
    const usage = process.cpuUsage();
    if (this.lastCpu) {
      const elapsedMs = Number(t - this.lastCpu.t) / 1e6;
      const usedMs = (usage.user - this.lastCpu.user + usage.system - this.lastCpu.system) / 1000;
      this.cpuPercent = elapsedMs > 0 ? Math.round((usedMs / elapsedMs) * 1000) / 10 : 0;
    }
    this.lastCpu = { t, user: usage.user, system: usage.system };
  }

  startCpuSampling(intervalMs = 5000) {
    this.sampleCpu();
    const timer = setInterval(() => this.sampleCpu(), intervalMs);
    timer.unref();
    return () => clearInterval(timer);
  }

  snapshot(extra = {}) {
    const mem = process.memoryUsage();
    const mb = (bytes) => Math.round((bytes / 1048576) * 10) / 10;
    const out = {
      process: {
        pid: process.pid,
        uptimeSec: Math.round((this.now() - this.startedAt) / 1000),
        rssMB: mb(mem.rss),
        heapUsedMB: mb(mem.heapUsed),
        externalMB: mb(mem.external),
        cpuPercent: this.cpuPercent,
      },
      counters: { ...this.counters },
      latencyMs: {},
      ...extra,
    };
    for (const [name, sampler] of Object.entries(this.samples)) out.latencyMs[name] = sampler.summary();
    return out;
  }
}
