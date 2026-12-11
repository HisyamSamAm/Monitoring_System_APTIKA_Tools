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

/** Mengecek apakah string adalah JID atau ID Grup WhatsApp (tidak salah mengira nomor 0812-3456-7890 sebagai grup) */
export function isGroupJid(input) {
  if (typeof input !== 'string') return false;
  const t = input.trim();
  if (!t) return false;
  if (t.endsWith('@g.us')) {
    const local = t.slice(0, -5);
    return /^[\d-]+$/.test(local) && local.length >= 6;
  }
  if (/^\d{8,}-\d{8,}$/.test(t)) return true;
  if (/^120363\d{10,}$/.test(t)) return true;
  return false;
}

/**
 * Nomor / JID mentah -> JID yang siap dipakai Baileys (Pribadi & Grup).
 * Mengembalikan null kalau tidak valid.
 */
export function toJid(input) {
  if (input === undefined || input === null) return null;
  const t = String(input).trim();
  if (!t) return null;

  // 1. Jika sudah berformat JID grup atau terdeteksi sebagai ID grup
  if (isGroupJid(t)) {
    const cleanGroup = t.replace(/@g\.us$/i, '');
    return `${cleanGroup}@g.us`;
  }

  // 2. Jika sudah berformat JID nomor pribadi (@s.whatsapp.net)
  if (/^\d+@s\.whatsapp\.net$/.test(t)) {
    const num = normalizeNumber(t.replace(/@s\.whatsapp\.net$/, ''));
    return num ? `${num}@s.whatsapp.net` : t;
  }

  // 3. Jika berupa nomor telepon biasa (08..., +628..., 628...)
  const n = normalizeNumber(t);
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