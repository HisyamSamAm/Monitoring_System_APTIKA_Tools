// Pemroses pesan masuk: filter -> parse perintah -> cek otorisasi -> jalankan -> balas lewat antrean (prioritas).
import { parseCommand } from './commands.js';
import { extractText, resolveSenderNumber, timestampToMillis } from './messages.js';
import { splitMessage } from './text.js';

export function createIncomingHandler({
  commands,
  queue,
  metrics,
  logger,
  prefixes,
  maxMessageLen,
  normalize = (m) => m,
  resolvePN = async () => null,
  now = Date.now,
  staleAfterMs = 120_000,
}) {
  return async function handleIncoming(msg) {
    if (!msg?.message || msg.key?.fromMe) return;
    const jid = msg.key?.remoteJid;
    if (!jid || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return;

    const sentAt = timestampToMillis(msg.messageTimestamp);
    if (sentAt && now() - sentAt > staleAfterMs) return; // pesan lama yang baru tersinkron

    const parsed = parseCommand(extractText(msg.message, normalize), prefixes);
    if (!parsed) return;

    const sender = await resolveSenderNumber(msg, resolvePN);
    if (!commands.isAuthorized(sender)) {
      logger.warn(`Perintah "${parsed.name}" dari nomor tidak terdaftar (${sender ?? 'tidak diketahui'}) di ${jid} diabaikan.`);
      return;
    }

    metrics.counters.commands += 1;
    const reply = await commands.run({ ...parsed, jid, sender });
    if (!reply) return;
    for (const text of splitMessage(reply, maxMessageLen)) {
      queue.enqueue({ jid, text, priority: true }).catch(() => {}); // kegagalan sudah dicatat oleh onFail
    }
  };
}