// Merangkai semua komponen bot (tanpa membuka port / menyentuh process) supaya mudah dites end-to-end.
import { WhatsAppManager } from './whatsapp.js';
import { SendQueue } from './sendQueue.js';
import { Metrics } from './metrics.js';
import { createBackendClient } from './backendClient.js';
import { createCommands } from './commands.js';
import { createIncomingHandler } from './incoming.js';
import { createServer } from './server.js';

export function createBot({ config, logger, baileys, baileysLogger, normalizeMessageContent, backend }) {
  const metrics = new Metrics();
  const whatsapp = new WhatsAppManager({ config, logger, baileysLogger, baileys });

  const queue = new SendQueue({
    sender: (jid, text) => whatsapp.send(jid, text),
    waitUntilReady: (ms) => whatsapp.waitUntilReady(ms),
    minDelayMs: config.sendMinDelayMs,
    jitterMs: config.sendJitterMs,
    maxQueue: config.queueMax,
    connectWaitMs: config.connectWaitMs,
    sendTimeoutMs: config.sendTimeoutMs,
    onSent: (info) => metrics.recordSent(info),
    onFail: ({ jid, error }) => {
      metrics.recordFailed();
      logger.warn(`Gagal kirim ke ${jid}: ${error.message}`);
    },
  });

  const commands = createCommands({
    backend:
      backend ??
      createBackendClient({
        baseUrl: config.backendUrl,
        apiKey: config.backendApiKey,
      }),
    adminNumbers: config.adminNumbers,
    getGroups: () =>
      typeof whatsapp.getGroups === 'function'
        ? whatsapp.getGroups()
        : Promise.resolve([]),
    getBotInfo: () => {
      const s = metrics.snapshot();
      return {
        whatsappState: whatsapp.state,
        uptimeSec: s.process.uptimeSec,
        rssMB: s.process.rssMB,
        cpuPercent: s.process.cpuPercent,
        queueDepth: queue.depth,
        sent: s.counters.sent,
        failed: s.counters.failed,
      };
    },
  });

  const handleIncoming = createIncomingHandler({
    commands,
    queue,
    metrics,
    logger,
    prefixes: config.prefixes,
    maxMessageLen: config.maxMessageLen,
    normalize: normalizeMessageContent,
    resolvePN: (lid) => whatsapp.resolvePN(lid),
  });

  whatsapp.on('message-updates', (updates) => updates.forEach((u) => metrics.recordUpdate(u)));
  whatsapp.on('messages', ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      handleIncoming(msg).catch((err) => logger.error('Gagal memproses pesan masuk:', err));
    }
  });

  const app = createServer({ config, whatsapp, queue, metrics });
  return { app, whatsapp, queue, metrics, commands, handleIncoming };
}