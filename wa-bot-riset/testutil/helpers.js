import { EventEmitter } from 'node:events';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(predicate, timeoutMs = 2000, stepMs = 5) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await predicate()) return true;
    await sleep(stepMs);
  }
  throw new Error('waitFor: kondisi tidak terpenuhi dalam batas waktu');
}

export const silentLogger = { debug() {}, info() {}, warn() {}, error() {}, child() { return this; } };

/** Baileys palsu: mensimulasikan socket, QR, open/close, pesan masuk — tanpa jaringan. */
export function makeFakeBaileys({ version = [2, 3000, 1] } = {}) {
  const sockets = [];
  const b = {
    DisconnectReason: { loggedOut: 401, connectionReplaced: 440, forbidden: 403, restartRequired: 515, badSession: 500, connectionClosed: 428 },
    Browsers: { ubuntu: (name) => ['Ubuntu', name, '22.04.4'] },
    useMultiFileAuthState: async () => ({ state: { creds: { registered: false } }, saveCreds: async () => {} }),
    fetchLatestBaileysVersion: async () => ({ version }),
    makeWASocket: (cfg) => {
      const sock = {
        cfg,
        ev: new EventEmitter(),
        user: null,
        sent: [],
        pairingRequests: [],
        ended: false,
        end() { this.ended = true; },
        async sendMessage(jid, content) {
          const id = `MSG${this.sent.length + 1}`;
          this.sent.push({ jid, text: content.text, id });
          return { key: { id, remoteJid: jid, fromMe: true }, message: { conversation: content.text } };
        },
        async requestPairingCode(num) {
          this.pairingRequests.push(num);
          return 'ABCD1234';
        },
        signalRepository: { lidMapping: { getPNForLID: async () => null } },
      };
      sockets.push(sock);
      return sock;
    },
  };
  return { b, sockets };
}
