import type { TrendPoint } from "./types";

export interface AppLatencyRef {
  name: string;
  latencyMs: number;
}

export interface DashboardTelemetrySummary {
  total: number;
  online: number;
  warning: number;
  offline: number;
  maintenance: number;
  uptimePct: number;
  offlinePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  slowCount: number;
  slaCompliancePct: number;
  sslExpiringCount: number;
  fastestApp: AppLatencyRef | null;
  slowestApp: AppLatencyRef | null;
  trendDeltaPct: number | null;
  sparklines: {
    uptime: number[];
    offline: number[];
    latency: number[];
    sla: number[];
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getWibGreeting(date: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    hour: "numeric",
    hour12: false,
  }).format(date);
  const hour = Number(hourStr) % 24;
  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if (hour >= 15 && hour < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export function buildSmoothSparklinePaths(
  values: number[],
  width: number,
  height: number
): { linePath: string; areaPath: string } {
  const safeW = Math.max(10, Number.isFinite(width) ? width : 320);
  const safeH = Math.max(10, Number.isFinite(height) ? height : 56);
  const padTop = 8;
  const padBottom = 10;
  const usableH = Math.max(4, safeH - padTop - padBottom);

  const clean = (values || []).filter((n) => typeof n === "number" && Number.isFinite(n));
  if (clean.length === 0) {
    const midY = (padTop + usableH * 0.55).toFixed(1);
    return {
      linePath: `M 0 ${midY} L ${safeW} ${midY}`,
      areaPath: `M 0 ${midY} L ${safeW} ${midY} L ${safeW} ${safeH} L 0 ${safeH} Z`,
    };
  }
  if (clean.length === 1) {
    const y = (padTop + usableH * 0.45).toFixed(1);
    return {
      linePath: `M 0 ${y} L ${safeW} ${y}`,
      areaPath: `M 0 ${y} L ${safeW} ${y} L ${safeW} ${safeH} L 0 ${safeH} Z`,
    };
  }

  const minVal = Math.min(...clean);
  const maxVal = Math.max(...clean);
  const span = maxVal - minVal;

  const pts = clean.map((v, idx) => {
    const x = (idx / (clean.length - 1)) * safeW;
    const norm = span > 0 ? (v - minVal) / span : 0.5;
    const y = padTop + (1 - norm) * usableH;
    return { x, y };
  });

  let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, 2, safeH - 2);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, 2, safeH - 2);

    linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const areaPath = `${linePath} L ${safeW.toFixed(1)} ${safeH.toFixed(1)} L 0 ${safeH.toFixed(1)} Z`;
  return { linePath, areaPath };
}

export function computeDashboardTelemetry(
  applications: any[] = [],
  trendPoints: TrendPoint[] = [],
  nowMs: number = Date.now()
): DashboardTelemetrySummary {
  const apps = Array.isArray(applications) ? applications : [];
  const total = apps.length;

  let online = 0;
  let warning = 0;
  let offline = 0;
  let maintenance = 0;
  let slowCount = 0;
  let sslExpiringCount = 0;
  let slaEligible = 0;
  let slaCompliant = 0;

  const latencyItems: AppLatencyRef[] = [];

  for (const app of apps) {
    const rawStatus = String(app?.status || "ONLINE").toUpperCase();
    if (rawStatus === "ONLINE" || rawStatus === "NORMAL") online += 1;
    else if (rawStatus === "WARNING") warning += 1;
    else if (rawStatus === "OFFLINE" || rawStatus === "CRITICAL" || rawStatus === "DOWN") {
      offline += 1;
    } else if (rawStatus === "MAINTENANCE") {
      maintenance += 1;
    } else {
      online += 1;
    }

    const rawLat = app?.lastLatencyMs ?? app?.latency ?? null;
    if (rawLat != null && Number.isFinite(Number(rawLat)) && Number(rawLat) > 0) {
      const lat = Math.round(Number(rawLat));
      latencyItems.push({ name: String(app?.name || "Layanan"), latencyMs: lat });
      if (lat > 5000) slowCount += 1;
    }

    if (app?.uptimePercent != null && Number.isFinite(Number(app.uptimePercent))) {
      slaEligible += 1;
      if (Number(app.uptimePercent) >= 99) slaCompliant += 1;
    }

    if (app?.sslValidTo) {
      const expMs = new Date(app.sslValidTo).getTime();
      if (Number.isFinite(expMs)) {
        const diffDays = Math.ceil((expMs - nowMs) / 86_400_000);
        if (diffDays <= 30) sslExpiringCount += 1;
      }
    }
  }

  latencyItems.sort((a, b) => a.latencyMs - b.latencyMs);
  const avgLatencyMs =
    latencyItems.length > 0
      ? Math.round(latencyItems.reduce((acc, item) => acc + item.latencyMs, 0) / latencyItems.length)
      : 0;
  const p95Index =
    latencyItems.length > 0 ? Math.min(latencyItems.length - 1, Math.floor(latencyItems.length * 0.95)) : -1;
  const p95LatencyMs = p95Index >= 0 ? latencyItems[p95Index].latencyMs : 0;

  const uptimePct = total > 0 ? Number(((online / total) * 100).toFixed(2)) : 0;
  const offlinePct = total > 0 ? Number(((offline / total) * 100).toFixed(2)) : 0;
  const slaCompliancePct =
    slaEligible > 0 ? Number(((slaCompliant / slaEligible) * 100).toFixed(2)) : uptimePct;

  const validTrend = Array.isArray(trendPoints) ? trendPoints : [];
  const uptimeSeries = validTrend.map((p) => {
    const sum = p.online + p.warning + p.offline;
    return sum > 0 ? (p.online / sum) * 100 : uptimePct;
  });
  const offlineSeries = validTrend.map((p) => p.offline);

  let trendDeltaPct: number | null = null;
  if (uptimeSeries.length >= 2) {
    trendDeltaPct = Number((uptimeSeries[uptimeSeries.length - 1] - uptimeSeries[0]).toFixed(2));
  }

  // Sample real latency distribution evenly from min through max (up to 7 quantiles)
  const latencyWave: number[] = [];
  if (latencyItems.length >= 2) {
    const slots = Math.min(7, latencyItems.length);
    for (let i = 0; i < slots; i += 1) {
      const idx = Math.round((i / (slots - 1)) * (latencyItems.length - 1));
      latencyWave.push(latencyItems[idx].latencyMs);
    }
  }

  return {
    total,
    online,
    warning,
    offline,
    maintenance,
    uptimePct,
    offlinePct,
    avgLatencyMs,
    p95LatencyMs,
    slowCount,
    slaCompliancePct,
    sslExpiringCount,
    fastestApp: latencyItems[0] ?? null,
    slowestApp: latencyItems.length > 0 ? latencyItems[latencyItems.length - 1] : null,
    trendDeltaPct,
    sparklines: {
      uptime:
        uptimeSeries.length >= 2
          ? uptimeSeries
          : [uptimePct, uptimePct, uptimePct, uptimePct],
      offline:
        offlineSeries.length >= 2 ? offlineSeries : [offline, offline, offline, offline],
      latency:
        latencyWave.length >= 2
          ? latencyWave
          : [avgLatencyMs, avgLatencyMs, avgLatencyMs, avgLatencyMs],
      sla:
        uptimeSeries.length >= 2
          ? uptimeSeries
          : [slaCompliancePct, slaCompliancePct, slaCompliancePct, slaCompliancePct],
    },
  };
}
