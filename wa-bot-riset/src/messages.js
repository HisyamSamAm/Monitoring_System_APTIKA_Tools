// Membaca pesan masuk Baileys: ambil teks & tentukan siapa pengirimnya.
import { jidToNumber } from './phone.js';

/** Ambil teks dari pesan (sudah membuka bungkus ephemeral / view-once lewat fungsi normalize dari Baileys). */
export function extractText(message, normalize = (m) => m) {
  const content = normalize(message);
  return (
    content?.conversation ??
    content?.extendedTextMessage?.text ??
    content?.imageMessage?.caption ??
    content?.videoMessage?.caption ??
    ''
  );
}

/** messageTimestamp bisa berupa number atau objek Long. */
export function timestampToMillis(ts) {
  if (ts === undefined || ts === null) return null;
  const seconds = typeof ts === 'object' && typeof ts.toNumber === 'function' ? ts.toNumber() : Number(ts);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
}

/**
 * Nomor telepon pengirim. Di Baileys v7 pengirim bisa berupa LID (@lid); nomor aslinya ada di
 * field *Alt atau bisa dicari lewat pemetaan LID->nomor.
 */
export async function resolveSenderNumber(msg, resolvePN = async () => null) {
  const key = msg.key ?? {};
  const isGroup = String(key.remoteJid ?? '').endsWith('@g.us');
  const primary = isGroup ? key.participant : key.remoteJid;
  const alt = isGroup ? key.participantAlt : key.remoteJidAlt;

  for (const jid of [alt, primary]) {
    const n = jidToNumber(jid);
    if (n) return n;
  }
  if (primary && String(primary).endsWith('@lid')) {
    return jidToNumber(await resolvePN(primary));
  }
  return null;
}
