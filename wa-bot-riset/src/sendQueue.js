// Antrean kirim pesan: satu per satu, dengan jeda minimum + jitter (anti-ban),
// retry, dan menunggu koneksi WhatsApp pulih. Pesan prioritas (balasan chatbot) disisipkan di depan.

export class QueueError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'QueueError';
    this.code = code; // QUEUE_FULL | WA_NOT_CONNECTED | SEND_FAILED
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class SendQueue {
  constructor({
    sender, // async (jid, text) => ({ id })
    waitUntilReady, // async (ms) => boolean
    minDelayMs = 1200,
    jitterMs = 600,
    maxQueue = 1000,
    connectWaitMs = 60000,
    sendTimeoutMs = 30000,
    maxAttempts = 3,
    retryBaseMs = 1000,
    now = Date.now,
    sleep = defaultSleep,
    random = Math.random,
    onSent = () => {},
    onFail = () => {},
  }) {
    Object.assign(this, {
      sender, waitUntilReady, minDelayMs, jitterMs, maxQueue, connectWaitMs, sendTimeoutMs,
      maxAttempts, retryBaseMs, now, sleep, random, onSent, onFail,
    });
    this.items = [];
    this.busy = false;
    this.lastSendAt = 0;
  }

  get depth() {
    return this.items.length;
  }
  get inFlight() {
    return this.busy ? 1 : 0;
  }
  hasRoom(n = 1) {
    return this.items.length + n <= this.maxQueue;
  }

  enqueue({ jid, text, t0 = null, priority = false }) {
    if (!this.hasRoom(1)) {
      return Promise.reject(new QueueError('QUEUE_FULL', 'Antrean pesan penuh'));
    }
    return new Promise((resolve, reject) => {
      const item = { jid, text, t0, priority, enqueuedAt: this.now(), resolve, reject };
      if (priority) {
        // sisipkan setelah item prioritas lain, tetapi di depan item biasa (urutan antar-prioritas tetap FIFO)
        let idx = 0;
        while (idx < this.items.length && this.items[idx].priority) idx += 1;
        this.items.splice(idx, 0, item);
      } else {
        this.items.push(item);
      }
      this.#pump();
    });
  }

  async #pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.items.length) {
        const item = this.items.shift();
        await this.#respectSpacing();
        await this.#process(item);
      }
    } finally {
      this.busy = false;
    }
  }

  async #respectSpacing() {
    const gap = this.minDelayMs + this.random() * this.jitterMs;
    const wait = this.lastSendAt + gap - this.now();
    if (wait > 0) await this.sleep(wait);
  }

  async #process(item) {
    // Batas tunggu koneksi dihitung dari waktu masuk antrean, jadi pesan yang sudah lama
    // menunggu saat WhatsApp putus akan gagal cepat (bukan menumpuk menunggu satu per satu).
    const deadline = item.enqueuedAt + this.connectWaitMs;
    let lastError;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const ready = await this.waitUntilReady(Math.max(0, deadline - this.now()));
      if (!ready) {
        const err = new QueueError('WA_NOT_CONNECTED', 'WhatsApp belum terhubung');
        this.onFail({ jid: item.jid, error: err });
        item.reject(err);
        return;
      }

      const startedAt = this.now();
      let timeoutHandle = null;
      try {
        const sendPromise = Promise.resolve(this.sender(item.jid, item.text));
        // Prevent unhandledRejection if sendPromise settles after timeout wins the race
        sendPromise.catch(() => {});
        const res =
          this.sendTimeoutMs > 0
            ? await Promise.race([
                sendPromise,
                new Promise((_, reject) => {
                  timeoutHandle = setTimeout(
                    () => reject(new Error(`SEND_TIMEOUT setelah ${this.sendTimeoutMs}ms`)),
                    this.sendTimeoutMs
                  );
                }),
              ])
            : await sendPromise;
        const sentAt = this.now();
        this.lastSendAt = sentAt;
        const info = {
          messageId: res?.id ?? null,
          jid: item.jid,
          attempts: attempt,
          enqueuedAt: item.enqueuedAt,
          sentAt,
          queueWaitMs: startedAt - item.enqueuedAt,
          sendMs: sentAt - startedAt,
          t0: item.t0,
        };
        this.onSent(info);
        item.resolve(info);
        return;
      } catch (err) {
        lastError = err;
        this.lastSendAt = this.now();
        if (attempt < this.maxAttempts) await this.sleep(this.retryBaseMs * 2 ** (attempt - 1));
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
    }

    const failure = new QueueError('SEND_FAILED', lastError?.message || 'Gagal mengirim pesan');
    this.onFail({ jid: item.jid, error: failure });
    item.reject(failure);
  }
}
