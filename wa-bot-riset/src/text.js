// Helper teks.

/** Pecah teks panjang di batas baris supaya tiap bagian <= maxLen karakter. */
export function splitMessage(text, maxLen = 3500) {
  const s = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!s) return [];
  if (s.length <= maxLen) return [s];

  const parts = [];
  let current = '';
  for (const line of s.split('\n')) {
    if (line.length > maxLen) {
      if (current) {
        parts.push(current);
        current = '';
      }
      for (let i = 0; i < line.length; i += maxLen) parts.push(line.slice(i, i + maxLen));
      continue;
    }
    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length > maxLen) {
      parts.push(current);
      current = line;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** "05 Nov 2026 14.05.09 WIB" */
export function formatWib(date = new Date()) {
  const text = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return `${text.replace(',', '')} WIB`;
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}h ${h}j ${m}m`;
  if (h) return `${h}j ${m}m`;
  if (m) return `${m}m ${s % 60}d`;
  return `${s}d`;
}
