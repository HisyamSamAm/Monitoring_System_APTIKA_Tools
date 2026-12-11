// Manajer koneksi WhatsApp berbasis Baileys (WebSocket langsung — TIDAK memakai browser/Puppeteer).
// Dependensi Baileys disuntikkan lewat parameter "baileys" supaya logika koneksi bisa dites tanpa jaringan.
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';

const STATES = ['idle', 'connecting', 'qr', 'open', 'closed', 'logged_out', 'replaced', 'forbidden', 'stopped'];

export class WhatsAppManager extends EventEmitter {
  constructor({ config, logger, baileysLogger, baileys, random = Math.random }) {
    super();
    this.setMaxListeners(50);
    this.config = config;
    this.logger = logger;
    this.baileysLogger = baileysLogger;
    this.b = baileys;
    this.random = random;

    this.state = 'idle';
    this.sock = null;
    this.user = null;
    this.qr = null;
    this.pairingCode = null;

    this.generation = 0; // naik tiap sambungan baru; event dari socket lama diabaikan
    this.attempt = 0;
    this.badSessionCount = 0;
    this.stopped = false;
    this.reconnectTimer = null;
    this.pairingRequested = false;
    this.sentCache = new Map(); // dipakai getMessage() untuk retry enkripsi
  }

  get ready() {
    return this.state === 'open' && Boolean(this.sock);
  }

  async start() {
    this.stopped = false;
    await this.#connect();
  }

  async stop() {
    this.stopped = true;
    this.generation += 1;
    clearTimeout(this.reconnectTimer);
    try {
      this.sock?.end(undefined);
    } catch {
      /* socket sudah mati */
    }
    this.sock = null;
    this.#setState('stopped');
  }

  async getGroups() {
    if (!this.sock || this.state !== 'open') {
      throw new Error('WhatsApp belum terhubung');
    }
    const groupsObj = await this.sock.groupFetchAllParticipating();
    return Object.values(groupsObj).map((g) => ({
      id: g.id, // contoh: 120363012345678901@g.us
      subject: g.subject || 'Tanpa Nama',
      participantsCount: g.participants?.length ?? 0,
    }));
  }

  waitUntilReady(ms) {
    if (this.ready) return Promise.resolve(true);
    if (!(ms > 0)) return Promise.resolve(false);
    return new Promise((resolve) => {
      const onOpen = () => {
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.off('open', onOpen);
        resolve(false);
      }, ms);
      this.once('open', onOpen);
    });
  }

  async send(jid, text) {
    if (!this.ready) throw new Error('WhatsApp belum terhubung');
    const sent = await this.sock.sendMessage(jid, { text });
    const id = sent?.key?.id ?? null;
    if (id && sent.message) {
      this.sentCache.set(id, sent.message);
      while (this.sentCache.size > 500) this.sentCache.delete(this.sentCache.keys().next().value);
    }
    return { id };
  }

  /** LID (@lid) -> nomor telepon (@s.whatsapp.net), kalau WhatsApp sudah pernah memberi tahu pemetaannya. */
  async resolvePN(lid) {
    try {
      return (await this.sock?.signalRepository?.lidMapping?.getPNForLID(lid)) ?? null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- internal

  #setState(state) {
    if (this.state === state) return;
    this.state = state;
    this.emit('state', state);
  }

  async #resolveVersion() {
    let timer = null;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 5000);
      });
      const res = await Promise.race([this.b.fetchLatestBaileysVersion(), timeout]);
      return res?.version;
    } catch (err) {
      this.logger.warn('Gagal mengambil versi WhatsApp Web terbaru, pakai versi bawaan Baileys:', err.message);
      return undefined;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async #connect() {
    const gen = ++this.generation;
    this.#setState('connecting');
    this.pairingRequested = false;

    const { state: authState, saveCreds } = await this.b.useMultiFileAuthState(this.config.authDir);
    const version = await this.#resolveVersion();
    if (gen !== this.generation || this.stopped) return;

    const socketConfig = {
      auth: authState,
      logger: this.baileysLogger,
      browser: this.b.Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false, // supaya notifikasi tetap masuk ke HP admin
      // Hemat RAM/CPU: tidak menarik riwayat chat penuh. JANGAN override shouldSyncHistoryMessage:
      // sync awal tetap dibutuhkan Baileys v7 untuk pemetaan LID (mematikannya memicu error sesi).
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      getMessage: async (key) => this.sentCache.get(key.id),
    };
    if (version) socketConfig.version = version;

    const sock = this.b.makeWASocket(socketConfig);
    this.sock = sock;

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (update) => {
      if (gen !== this.generation) return;
      this.#onConnectionUpdate(sock, authState, update).catch((err) =>
        this.logger.error('Error saat memproses connection.update:', err),
      );
    });
    sock.ev.on('messages.upsert', (event) => {
      if (gen === this.generation) this.emit('messages', event);
    });
    sock.ev.on('messages.update', (updates) => {
      if (gen === this.generation) this.emit('message-updates', updates);
    });
  }

  async #onConnectionUpdate(sock, authState, { connection, lastDisconnect, qr }) {
    if (qr) {
      this.qr = qr;
      this.#setState('qr');
      this.emit('qr', qr);

      if (this.config.pairingNumber && !authState.creds.registered && !this.pairingRequested) {
        this.pairingRequested = true;
        try {
          this.pairingCode = await sock.requestPairingCode(this.config.pairingNumber);
          this.emit('pairing-code', this.pairingCode);
        } catch (err) {
          this.pairingRequested = false;
          this.logger.error('Gagal meminta pairing code:', err.message);
        }
      }
    }

    if (connection === 'open') {
      this.attempt = 0;
      this.badSessionCount = 0;
      this.qr = null;
      this.pairingCode = null;
      this.user = sock.user ?? null;
      this.#setState('open');
      this.emit('open', this.user);
      return;
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const reason = lastDisconnect?.error?.message ?? 'tidak diketahui';
      this.logger.warn(`Koneksi WhatsApp terputus (kode ${code ?? '-'}): ${reason}`);
      this.qr = null;
      await this.#handleClose(code);
    }
  }

  async #handleClose(code) {
    const R = this.b.DisconnectReason;
    if (this.stopped) return;

    switch (code) {
      case R.loggedOut: {
        // Perangkat dihapus dari "Perangkat tertaut" di HP -> sesi lama tidak berlaku lagi.
        this.logger.warn('Sesi di-logout dari HP. Menghapus sesi lama dan menyiapkan QR baru...');
        this.#setState('logged_out');
        await this.#wipeAuth();
        this.attempt = 0;
        this.#scheduleReconnect(this.config.reconnectBaseMs);
        return;
      }
      case R.connectionReplaced: {
        // Ada proses lain yang memakai sesi yang sama (mis. bot dijalankan dobel). Jangan rebutan.
        this.logger.error('Sesi dipakai oleh instance lain (connectionReplaced). Hentikan instance ganda lalu restart bot.');
        this.#setState('replaced');
        return;
      }
      case R.forbidden: {
        this.logger.error('WhatsApp menolak akses (403). Nomor mungkin dibatasi/diblokir. Tidak mencoba reconnect.');
        this.#setState('forbidden');
        return;
      }
      case R.restartRequired: {
        this.#setState('closed');
        this.#scheduleReconnect(0); // normal terjadi tepat setelah pairing berhasil
        return;
      }
      case R.badSession: {
        this.badSessionCount += 1;
        if (this.badSessionCount >= 3) {
          this.logger.warn('Sesi rusak berulang kali. Menghapus sesi dan meminta pairing ulang...');
          await this.#wipeAuth();
          this.badSessionCount = 0;
        }
        break;
      }
      default:
    }

    this.#setState('closed');
    const base = Math.min(this.config.reconnectMaxMs, this.config.reconnectBaseMs * 2 ** this.attempt);
    this.attempt += 1;
    const delay = Math.round(base + this.random() * base * 0.25);
    this.logger.info(`Mencoba menyambung ulang dalam ${delay} ms (percobaan ke-${this.attempt})...`);
    this.#scheduleReconnect(delay);
  }

  async #wipeAuth() {
    await fs.rm(this.config.authDir, { recursive: true, force: true });
  }

  #scheduleReconnect(delayMs) {
    if (this.stopped) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.#connect().catch((err) => {
        this.logger.error('Gagal membuat koneksi WhatsApp:', err);
        const base = Math.min(this.config.reconnectMaxMs, this.config.reconnectBaseMs * 2 ** this.attempt);
        this.attempt += 1;
        this.#scheduleReconnect(base);
      });
    }, delayMs);
  }
}

export { STATES };
