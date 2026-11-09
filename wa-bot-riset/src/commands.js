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

export function createCommands({ backend, adminNumbers = [], getBotInfo = () => ({}), now = () => new Date() }) {
  const adminSet = new Set(adminNumbers);
  const isAuthorized = (number) => Boolean(number) && adminSet.has(number);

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
        '*!info* — kondisi bot (koneksi, RAM, antrean)',
        '*!ping* — tes bot hidup',
      ].join('\n');
    },

    async ping() {
      return `🏓 pong — ${formatWib(now())}`;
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
  };

  /** @returns {Promise<string|null>} teks balasan, atau null kalau perintah tidak dikenal */
  async function run({ name, args }) {
    const handler = handlers[aliases[name] ?? name];
    if (!handler) return `Perintah *!${name}* tidak dikenal. Ketik *!help* untuk daftar perintah.`;
    try {
      return await handler({ args });
    } catch (err) {
      return `⚠️ Tidak bisa mengambil data dari backend monitoring (${err.message}). Coba lagi sebentar.`;
    }
  }

  return { run, isAuthorized };
}
