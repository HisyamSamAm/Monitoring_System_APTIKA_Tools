// Perintah chatbot. Semua jawaban dibuat dari data backend monitoring yang sudah ada.
import { formatWib, formatDuration } from './text.js';

const ICON = { ONLINE: '✅', WARNING: '⚠️', OFFLINE: '🔴', MAINTENANCE: '🛠️' };
const statusOf = (app) => String(app.status ?? 'UNKNOWN').toUpperCase();
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'id');

export function parseCommand(text, prefixes = ['!', '/']) {
  const t = String(text ?? '').trim();
  const prefix = prefixes.find((p) => t.startsWith(p));
  if (!prefix) return null;
  const [word, ...rest] = t.slice(prefix.length).trim().split(/\s+/);
  if (!word) return null;
  return { name: word.toLowerCase(), args: rest.join(' ').trim() };
}

export function createCommands({
  backend,
  adminNumbers = [],
  getBotInfo = () => ({}),
  getGroups = async () => [],
  now = () => new Date(),
}) {
  const adminSet = new Set(adminNumbers);
  // Jika ADMIN_NUMBERS kosong di .env, izinkan semua; jika diisi, cek apakah termasuk admin
  const isAuthorized = (number) => (adminSet.size === 0 ? true : Boolean(number) && adminSet.has(number));

  const listApps = (title, apps, limit = 40) => {
    if (!apps.length) return `${title}\n\nTidak ada. 🎉`;
    const shown = apps.sort(byName).slice(0, limit);
    const lines = shown.map((a, i) => `${i + 1}. ${a.name}\n   ${a.url}`);
    const more = apps.length > limit ? `\n\n…dan ${apps.length - limit} lainnya. Lihat dashboard untuk daftar lengkap.` : '';
    return `${title} (${apps.length})\n\n${lines.join('\n')}${more}`;
  };

  const handlers = {
    async help() {
      return [
        '🤖 *Bot Monitoring APTIKA*',
        '',
        '*!status* — ringkasan seluruh aplikasi',
        '*!down* — daftar aplikasi OFFLINE',
        '*!warning* — daftar aplikasi lambat (WARNING)',
        '*!cek <nama/url>* — cek status aplikasi tertentu',
        '*!id* — cek JID chat / ID Grup saat ini (@g.us)',
        '*!grup* — daftar semua grup WA yang diikuti bot',
        '*!info* — kondisi bot (koneksi, RAM, antrean)',
        '*!ping* — tes bot hidup',
      ].join('\n');
    },

    async ping() {
      return `🏓 pong — ${formatWib(now())}`;
    },

    async id({ jid, sender }) {
      const isGroup = String(jid ?? '').endsWith('@g.us');
      if (isGroup) {
        return [
          '📌 *Informasi ID Grup*',
          `JID Grup: \`${jid}\``,
          `Pengirim: ${sender ?? '-'}`,
          '',
          'Salin JID Grup di atas ke `WA_ALERT_TARGETS` pada file `.env` backend untuk menerima notifikasi di grup ini.',
        ].join('\n');
      }
      return [
        '📌 *Informasi Chat Pribadi*',
        `JID: \`${jid ?? '-'}\``,
        `Nomor: ${sender ?? '-'}`,
      ].join('\n');
    },

    async grup() {
      const groups = await getGroups();
      if (!groups.length) return 'Bot belum bergabung ke grup WhatsApp mana pun.';
      const lines = groups.map((g, idx) => `${idx + 1}. *${g.subject}*\n   ID: \`${g.id}\` (${g.participantsCount} anggota)`);
      return `👥 *Daftar Grup WhatsApp Bot (${groups.length})*\n\n${lines.join('\n\n')}`;
    },

    async status() {
      const apps = await backend.getApplications();
      const count = {};
      for (const a of apps) count[statusOf(a)] = (count[statusOf(a)] ?? 0) + 1;
      const known = ['ONLINE', 'WARNING', 'OFFLINE', 'MAINTENANCE'];
      const other = apps.length - known.reduce((sum, k) => sum + (count[k] ?? 0), 0);
      const lines = [
        '📊 *Status Monitoring APTIKA*',
        `Total aplikasi: ${apps.length}`,
        `${ICON.ONLINE} Online: ${count.ONLINE ?? 0}`,
        `${ICON.WARNING} Warning: ${count.WARNING ?? 0}`,
        `${ICON.OFFLINE} Offline: ${count.OFFLINE ?? 0}`,
      ];
      if (count.MAINTENANCE) lines.push(`${ICON.MAINTENANCE} Maintenance: ${count.MAINTENANCE}`);
      if (other > 0) lines.push(`❔ Belum dicek: ${other}`);
      lines.push(`🕒 ${formatWib(now())}`);
      return lines.join('\n');
    },

    async down() {
      const apps = await backend.getApplications();
      return listApps(`${ICON.OFFLINE} *Aplikasi OFFLINE*`, apps.filter((a) => statusOf(a) === 'OFFLINE'));
    },

    async warning() {
      const apps = await backend.getApplications();
      return listApps(`${ICON.WARNING} *Aplikasi WARNING (lambat)*`, apps.filter((a) => statusOf(a) === 'WARNING'));
    },

    async cek({ args }) {
      if (!args) return 'Format: *!cek <nama atau url>*\nContoh: !cek sapawarga';
      const q = args.toLowerCase();
      const apps = await backend.getApplications();
      const hits = apps
        .filter((a) => String(a.name).toLowerCase().includes(q) || String(a.url).toLowerCase().includes(q))
        .sort(byName);
      if (!hits.length) return `Tidak ada aplikasi yang cocok dengan "${args}".`;
      const lines = hits.slice(0, 10).map((a) => `${ICON[statusOf(a)] ?? '❔'} *${a.name}* — ${statusOf(a)}\n   ${a.url}`);
      const more = hits.length > 10 ? `\n\n…dan ${hits.length - 10} lainnya. Persempit kata kunci.` : '';
      return `${lines.join('\n')}${more}`;
    },

    async info() {
      const i = getBotInfo();
      return [
        '🛠️ *Info Bot*',
        `Koneksi WA: ${i.whatsappState ?? '-'}`,
        `Uptime bot: ${formatDuration(i.uptimeSec ?? 0)}`,
        `RAM (RSS): ${i.rssMB ?? '-'} MB`,
        `CPU: ${i.cpuPercent ?? '-'}%`,
        `Antrean kirim: ${i.queueDepth ?? 0}`,
        `Terkirim: ${i.sent ?? 0} • Gagal: ${i.failed ?? 0}`,
      ].join('\n');
    },
  };

  const aliases = {
    menu: 'help', bantuan: 'help', start: 'help',
    ringkasan: 'status', mati: 'down', offline: 'down', lambat: 'warning',
    app: 'cek', cari: 'cek', bot: 'info',
    idgrup: 'id', jid: 'id', groups: 'grup', listgrup: 'grup',
  };

  /** @returns {Promise<string|null>} teks balasan, atau null kalau perintah tidak dikenal */
  async function run({ name, args, jid, sender }) {
    const handler = handlers[aliases[name] ?? name];
    if (!handler) return `Perintah *!${name}* tidak dikenal. Ketik *!help* untuk daftar perintah.`;
    try {
      return await handler({ args, jid, sender });
    } catch (err) {
      return `⚠️ Tidak bisa mengambil data dari backend monitoring (${err.message}). Coba lagi sebentar.`;
    }
  }

  return { run, isAuthorized };
}