// Normalisasi nomor & JID WhatsApp.

/**
 * "0812-3456-7890", "+62 812 3456 7890", "620812..." -> "6281234567890".
 * Nomor yang tidak diawali 0 / 62 dianggap sudah berformat internasional lengkap.
 */
export function normalizeNumber(input) {
  if (input === undefined || input === null) return null;
  let digits = String(input).replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) digits = digits.slice(2); // 0062... -> 62...
  else if (digits.startsWith('0')) digits = '62' + digits.slice(1); // 0812... -> 62812...
  if (digits.startsWith('620')) digits = '62' + digits.slice(3); // 62081... (salah ketik) -> 6281...

  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

/** Nomor / JID mentah -> JID yang siap dipakai Baileys. Mengembalikan null kalau tidak valid. */
export function toJid(input) {
  if (typeof input === 'string') {
    const t = input.trim();
    if (/^[\d-]+@g\.us$/.test(t)) return t; // grup
    if (/^\d+@s\.whatsapp\.net$/.test(t)) return t; // nomor pribadi
  }
  const n = normalizeNumber(input);
  return n ? `${n}@s.whatsapp.net` : null;
}

/** "62812xxx:12@s.whatsapp.net" -> "62812xxx" (null kalau bukan JID berbasis nomor, mis. @lid / @g.us). */
export function jidToNumber(jid) {
  if (!jid) return null;
  const [user, server] = String(jid).split('@');
  if (server && server !== 's.whatsapp.net') return null;
  const number = user.split(':')[0];
  return /^\d+$/.test(number) ? number : null;
}
