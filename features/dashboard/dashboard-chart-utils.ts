import type { TrendPoint } from "./types";

export type HeatmapCellState = "stable" | "striped" | "degraded" | "outage" | "empty";

export interface OpdHeatmapDay {
  key: string;
  shortLabel: string;
  dateLabel: string;
}

export interface OpdHeatmapRow {
  code: string;
  name: string;
  cells: Array<{
    dayKey: string;
    state: HeatmapCellState;
    summary: string;
  }>;
}

export interface RadialGaugeTick {
  index: number;
  angleDeg: number;
  active: boolean;
  colorStep: number;
}

export interface DiagonalBarItem {
  key: string;
  label: string;
  uptimePct: number;
  online: number;
  warning: number;
  offline: number;
  isPeak: boolean;
}

const WIB_DAY_SHORT: Record<string, string> = {
  Mon: "S",
  Tue: "S",
  Wed: "R",
  Thu: "K",
  Fri: "J",
  Sat: "S",
  Sun: "M",
};

const WIB_DAY_ID: Record<string, string> = {
  Mon: "Sen",
  Tue: "Sel",
  Wed: "Rab",
  Thu: "Kam",
  Fri: "Jum",
  Sat: "Sab",
  Sun: "Min",
};

function toWibDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function buildOpdStabilityMatrix(
  applications: any[] = [],
  statusEvents: any[] = [],
  nowMs: number = Date.now()
): { days: OpdHeatmapDay[]; rows: OpdHeatmapRow[] } {
  const days: OpdHeatmapDay[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(nowMs - offset * 86_400_000);
    const key = toWibDateKey(dt);
    const wd = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
    }).format(dt);
    const dateLabel = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
    }).format(dt);
    days.push({
      key,
      shortLabel: WIB_DAY_SHORT[wd] ?? wd.slice(0, 1),
      dateLabel,
    });
  }

  const apps = Array.isArray(applications) ? applications : [];
  if (apps.length === 0) return { days, rows: [] };

  const appToOpd = new Map<string, string>();
  const opdStats = new Map<
    string,
    { code: string; name: string; total: number; offline: number; warning: number }
  >();

  for (const app of apps) {
    const rawCode = String(app?.department?.code || "JABAR").trim().toUpperCase();
    const rawName = String(app?.department?.name || rawCode).trim();
    if (app?.id != null) appToOpd.set(String(app.id), rawCode);

    const bucket = opdStats.get(rawCode) ?? {
      code: rawCode,
      name: rawName,
      total: 0,
      offline: 0,
      warning: 0,
    };
    bucket.total += 1;
    const st = String(app?.status || "ONLINE").toUpperCase();
    if (st === "OFFLINE" || st === "CRITICAL" || st === "DOWN") bucket.offline += 1;
    else if (st === "WARNING") bucket.warning += 1;
    opdStats.set(rawCode, bucket);
  }

  const topOpds = Array.from(opdStats.values())
    .sort((a, b) => {
      if (b.offline !== a.offline) return b.offline - a.offline;
      if (b.warning !== a.warning) return b.warning - a.warning;
      return b.total - a.total;
    })
    .slice(0, 4);

  const eventMap = new Map<
    string,
    { critical: number; warning: number; resolved: number; maintenance: number }
  >();
  for (const ev of Array.isArray(statusEvents) ? statusEvents : []) {
    const appId = ev?.applicationId ?? ev?.application?.id ?? ev?.appId;
    const opdCode = String(
      (appId != null ? appToOpd.get(String(appId)) : undefined) ||
        ev?.application?.department?.code ||
        ev?.opdCode ||
        ""
    )
      .trim()
      .toUpperCase();
    if (!opdCode) continue;

    const rawTime = ev?.createdAt || ev?.startedAt;
    const dt = rawTime ? new Date(rawTime) : null;
    if (!dt || Number.isNaN(dt.getTime())) continue;
    const dayKey = toWibDateKey(dt);
    const mapKey = `${opdCode}::${dayKey}`;

    const entry = eventMap.get(mapKey) ?? {
      critical: 0,
      warning: 0,
      resolved: 0,
      maintenance: 0,
    };
    const st = String(ev?.status || "open").trim().toLowerCase();
    const sev = String(ev?.severity || "critical").trim().toLowerCase();
    if (st === "resolved" || st === "selesai" || st === "pulih" || st === "online") {
      entry.resolved += 1;
    } else if (st === "maintenance" || st === "suppressed" || st === "pemeliharaan") {
      entry.maintenance += 1;
    } else if (sev === "major" || sev === "warning") {
      entry.warning += 1;
    } else {
      entry.critical += 1;
    }
    eventMap.set(mapKey, entry);
  }

  const todayKey = days[days.length - 1]?.key;

  const rows: OpdHeatmapRow[] = topOpds.map((opd) => ({
    code: opd.code,
    name: opd.name,
    cells: days.map((day) => {
      const hit = eventMap.get(`${opd.code}::${day.key}`);
      if (hit && hit.critical > 0) {
        return {
          dayKey: day.key,
          state: "outage",
          summary: `${day.dateLabel}: ${hit.critical} gangguan Non-Aktif`,
        };
      }
      if (hit && hit.warning > 0) {
        return {
          dayKey: day.key,
          state: "degraded",
          summary: `${day.dateLabel}: ${hit.warning} peringatan degradasi`,
        };
      }
      if (day.key === todayKey && opd.offline > 0) {
        return {
          dayKey: day.key,
          state: "outage",
          summary: `${day.dateLabel}: ${opd.offline} layanan Non-Aktif`,
        };
      }
      if (day.key === todayKey && opd.warning > 0) {
        return {
          dayKey: day.key,
          state: "degraded",
          summary: `${day.dateLabel}: ${opd.warning} layanan lambat`,
        };
      }
      if (hit && hit.maintenance > 0) {
        return {
          dayKey: day.key,
          state: "striped",
          summary: `${day.dateLabel}: ${hit.maintenance} pemeliharaan terjadwal`,
        };
      }
      if (hit && hit.resolved > 0) {
        return {
          dayKey: day.key,
          state: "striped",
          summary: `${day.dateLabel}: ${hit.resolved} layanan pulih`,
        };
      }
      return {
        dayKey: day.key,
        state: "stable",
        summary: `${day.dateLabel}: ${opd.total} layanan stabil`,
      };
    }),
  }));

  return { days, rows };
}

export function computeRadialGaugeTicks(
  percentage: number,
  totalTicks = 19
): RadialGaugeTick[] {
  const safeTotal = Math.max(3, Math.round(totalTicks));
  const clamped = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0;
  const activeCount = Math.round((clamped / 100) * safeTotal);

  return Array.from({ length: safeTotal }, (_, index) => {
    const angleDeg = -180 + (index / (safeTotal - 1)) * 180;
    return {
      index,
      angleDeg,
      active: index < activeCount,
      colorStep: index / Math.max(1, safeTotal - 1),
    };
  });
}

export function buildDiagonalTrendBars(
  points: TrendPoint[],
  fallbackOnline: number,
  fallbackWarning: number,
  fallbackOffline: number
): DiagonalBarItem[] {
  const source =
    Array.isArray(points) && points.length > 0
      ? points
      : [
          {
            date: toWibDateKey(new Date()),
            label: "Hari ini",
            online: fallbackOnline,
            warning: fallbackWarning,
            offline: fallbackOffline,
          },
        ];

  // Collapse 30-day arrays into 7 crisp buckets so thick CodeXr bars remain legible
  const bucketed: TrendPoint[] = [];
  if (source.length <= 7) {
    bucketed.push(...source);
  } else {
    const chunkSize = Math.ceil(source.length / 7);
    for (let i = 0; i < source.length; i += chunkSize) {
      const slice = source.slice(i, i + chunkSize);
      const last = slice[slice.length - 1];
      const online = Math.round(slice.reduce((s, p) => s + p.online, 0) / slice.length);
      const warning = Math.round(slice.reduce((s, p) => s + p.warning, 0) / slice.length);
      const offline = Math.round(slice.reduce((s, p) => s + p.offline, 0) / slice.length);
      bucketed.push({ date: last.date, label: last.label, online, warning, offline });
    }
  }

  const raw = bucketed.map((p, idx) => {
    const sum = p.online + p.warning + p.offline;
    const uptimePct = sum > 0 ? Number(((p.online / sum) * 100).toFixed(1)) : 0;
    let shortLbl = p.label;
    if (/^\d{4}-\d{2}-\d{2}/.test(p.date) && source.length <= 7) {
      const dt = new Date(`${p.date.slice(0, 10)}T12:00:00+07:00`);
      if (!Number.isNaN(dt.getTime())) {
        const wd = new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Jakarta",
          weekday: "short",
        }).format(dt);
        shortLbl = WIB_DAY_ID[wd] ?? p.label;
      }
    }
    return {
      key: `${p.date}-${idx}`,
      label: shortLbl,
      uptimePct,
      online: p.online,
      warning: p.warning,
      offline: p.offline,
      isPeak: false,
    };
  });

  let peakIdx = 0;
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].uptimePct >= raw[peakIdx].uptimePct) peakIdx = i;
  }
  if (raw[peakIdx]) raw[peakIdx].isPeak = true;
  return raw;
}
