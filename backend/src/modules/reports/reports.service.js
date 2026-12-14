const prisma = require("../../shared/db/prisma");
const {
  DEFAULT_SLA_TARGET,
  AT_RISK_MARGIN,
  SLA_FORMULA,
} = require("../../config/constants");
const {
  getWibDateKey,
  getWibStartDate,
  getWibMonthKey,
} = require("../../shared/utils/time");
const { getSettings } = require("../settings/settings.service");

function calculateSlaMetrics({
  totalChecks = 0,
  successfulChecks = 0,
  slaTargetPercent = DEFAULT_SLA_TARGET,
  atRiskMarginPercent = AT_RISK_MARGIN,
} = {}) {
  const target = Number.isFinite(Number(slaTargetPercent))
    ? Number(Number(slaTargetPercent).toFixed(2))
    : DEFAULT_SLA_TARGET;

  const total = Number(totalChecks) || 0;
  const ok = Math.min(total, Math.max(0, Number(successfulChecks) || 0));

  if (total <= 0) {
    return {
      uptimePercent: null,
      slaTargetPercent: target,
      slaDeltaPercent: null,
      slaStatus: "unmeasured",
    };
  }

  const uptimePercent = Number(((ok / total) * 100).toFixed(2));
  const slaDeltaPercent = Number((uptimePercent - target).toFixed(2));

  let slaStatus = "breached";
  if (uptimePercent >= target) {
    slaStatus = "compliant";
  } else if (uptimePercent >= target - atRiskMarginPercent) {
    slaStatus = "at_risk";
  }

  return {
    uptimePercent,
    slaTargetPercent: target,
    slaDeltaPercent,
    slaStatus,
  };
}

function toServiceStatus(appStatus) {
  const st = String(appStatus || "ONLINE").toUpperCase();
  if (st === "MAINTENANCE") return "MAINTENANCE";
  if (st === "OFFLINE" || st === "CRITICAL" || st === "DOWN") return "INACTIVE";
  if (st === "WARNING" || st === "DEGRADED") return "WARNING";
  return "ACTIVE";
}

function computePercentile(values, percentile) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return Math.round(sorted[idx]);
}

function matchesOpd(app, opdFilter) {
  if (!opdFilter) return true;
  const q = String(opdFilter).trim().toLowerCase();
  if (!q || q === "all") return true;
  const code = String(app.department?.code || "").toLowerCase();
  const name = String(app.department?.name || "").toLowerCase();
  return code === q || name === q || name.includes(q);
}

function extractDepartments(apps) {
  const deptMap = new Map();
  for (const app of apps) {
    if (app.department?.code) {
      deptMap.set(app.department.code.toLowerCase(), {
        code: app.department.code.toLowerCase(),
        name: app.department.name,
      });
    }
  }
  return [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function getUptimeReport(
  { days = 30, opd = "", slaStatus = "all", search = "" } = {},
  db = prisma
) {
  const rawDays = Number.parseInt(String(days || "30"), 10);
  const periodDays = [7, 30, 90].includes(rawDays) ? rawDays : 30;
  const opdFilter = String(opd || "").trim();
  const slaStatusFilter = String(slaStatus || "all").trim().toLowerCase();
  const searchQuery = String(search || "").trim().toLowerCase();

  const startDate = getWibStartDate(periodDays);

  const [settings, allApps] = await Promise.all([
    getSettings(db),
    db.application.findMany({
      include: { department: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const effectiveDefaultSla = settings.defaultSlaTarget ?? DEFAULT_SLA_TARGET;
  const departments = extractDepartments(allApps);

  const filteredApps = allApps.filter((app) => {
    if (!matchesOpd(app, opdFilter)) return false;
    if (searchQuery) {
      const hay = `${app.name || ""} ${app.url || ""} ${app.department?.name || ""} ${app.department?.code || ""}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  const filteredAppIds = filteredApps.map((a) => a.id);
  const scopedFilter =
    opdFilter || searchQuery ? { applicationId: { in: filteredAppIds } } : {};

  const [summaries, inactiveEvents] =
    filteredAppIds.length > 0
      ? await Promise.all([
          db.uptimeDailySummary.findMany({
            where: { date: { gte: startDate }, ...scopedFilter },
          }),
          db.incident.findMany({
            where: { createdAt: { gte: startDate }, ...scopedFilter },
            select: { applicationId: true },
          }),
        ])
      : [[], []];

  const summaryByApp = new Map();
  for (const s of summaries || []) {
    const prev = summaryByApp.get(s.applicationId) || { totalChecks: 0, successfulChecks: 0 };
    prev.totalChecks += Number(s.totalChecks || 0);
    prev.successfulChecks += Number(s.successfulChecks || 0);
    summaryByApp.set(s.applicationId, prev);
  }

  const inactiveCountByApp = new Map();
  for (const ev of inactiveEvents || []) {
    inactiveCountByApp.set(ev.applicationId, (inactiveCountByApp.get(ev.applicationId) || 0) + 1);
  }

  const computedItems = filteredApps.map((app) => {
    const agg = summaryByApp.get(app.id) || { totalChecks: 0, successfulChecks: 0 };
    const metrics = calculateSlaMetrics({
      totalChecks: agg.totalChecks,
      successfulChecks: agg.successfulChecks,
      slaTargetPercent: app.slaTargetPercent ?? effectiveDefaultSla,
    });

    return {
      id: app.id,
      appName: app.name,
      url: app.url,
      opdCode: app.department?.code || "jabar",
      opdName: app.department?.name || "Pemerintah Provinsi Jawa Barat",
      serviceStatus: toServiceStatus(app.status),
      isWafProtected: Boolean(app.isWafProtected),
      uptimePercent: metrics.uptimePercent,
      successfulChecks: agg.successfulChecks,
      totalChecks: agg.totalChecks,
      slaTargetPercent: metrics.slaTargetPercent,
      slaDeltaPercent: metrics.slaDeltaPercent,
      slaStatus: metrics.slaStatus,
      inactiveEventCount: inactiveCountByApp.get(app.id) || 0,
      lastCheckedAt: app.lastCheckedAt || null,
    };
  });

  const measuredItems = computedItems.filter(
    (item) => item.totalChecks > 0 && item.uptimePercent !== null
  );
  const avgUptimePercent =
    measuredItems.length > 0
      ? Number(
          (
            measuredItems.reduce((acc, item) => acc + item.uptimePercent, 0) /
            measuredItems.length
          ).toFixed(2)
        )
      : null;

  const compliantCount = computedItems.filter((i) => i.slaStatus === "compliant").length;
  const atRiskCount = computedItems.filter((i) => i.slaStatus === "at_risk").length;
  const breachedCount = computedItems.filter((i) => i.slaStatus === "breached").length;
  const unmeasuredCount = computedItems.filter((i) => i.slaStatus === "unmeasured").length;

  const eligibleForLowest = measuredItems.filter((i) => i.serviceStatus !== "MAINTENANCE");
  eligibleForLowest.sort(
    (a, b) => a.uptimePercent - b.uptimePercent || b.totalChecks - a.totalChecks
  );
  const lowestRow = eligibleForLowest[0] || null;
  const lowestUptime = lowestRow
    ? {
        appId: lowestRow.id,
        appName: lowestRow.appName,
        opdCode: lowestRow.opdCode,
        opdName: lowestRow.opdName,
        uptimePercent: lowestRow.uptimePercent,
        successfulChecks: lowestRow.successfulChecks,
        totalChecks: lowestRow.totalChecks,
      }
    : null;

  const items =
    slaStatusFilter && slaStatusFilter !== "all"
      ? computedItems.filter((i) => i.slaStatus === slaStatusFilter)
      : computedItems;

  return {
    periodDays,
    generatedAt: new Date().toISOString(),
    summary: {
      avgUptimePercent,
      compliantCount,
      atRiskCount,
      breachedCount,
      unmeasuredCount,
      totalMonitored: computedItems.length,
      lowestUptime,
    },
    slaPolicy: {
      defaultTargetPercent: effectiveDefaultSla,
      atRiskMarginPercent: AT_RISK_MARGIN,
      formula: SLA_FORMULA,
    },
    departments,
    items,
  };
}

function buildResponseTimePayload(range, departments, apps, perAppBuckets, globalBuckets, fallbackToCurrent) {
  const appRows = apps.map((app) => {
    const series = perAppBuckets.get(app.id) || [];
    const avgs = series.map((s) => s.avgMs).filter((v) => v != null);
    const maxs = series.map((s) => s.maxMs).filter((v) => v != null);
    const p95s = series.map((s) => s.p95Ms).filter((v) => v != null);

    const fallback = fallbackToCurrent ? (app.lastLatencyMs ?? null) : null;
    return {
      id: app.id,
      name: app.name,
      url: app.url,
      opdCode: app.department?.code || "jabar",
      opdName: app.department?.name || "Pemprov Jabar",
      serviceStatus: toServiceStatus(app.status),
      avgMs: avgs.length ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : fallback,
      maxMs: maxs.length ? Math.max(...maxs) : fallback,
      p95Ms: p95s.length ? Math.max(...p95s) : fallback,
      currentLatencyMs: app.lastLatencyMs ?? null,
      series,
    };
  });

  const timeline = [...globalBuckets.entries()].map(([bucketKey, gb]) => ({
    bucketKey,
    label: gb.label || bucketKey,
    avgMs: gb.avgs.length ? Math.round(gb.avgs.reduce((a, b) => a + b, 0) / gb.avgs.length) : null,
    maxMs: gb.maxs.length ? Math.max(...gb.maxs) : null,
    p95Ms: gb.p95s.length ? Math.round(gb.p95s.reduce((a, b) => a + b, 0) / gb.p95s.length) : null,
  }));

  const measured = appRows.filter((a) => a.avgMs != null);
  return {
    range,
    generatedAt: new Date().toISOString(),
    summary: {
      avgMs: measured.length
        ? Math.round(measured.reduce((acc, a) => acc + a.avgMs, 0) / measured.length)
        : null,
      maxMs: measured.length ? Math.max(...measured.map((a) => a.maxMs ?? 0)) : null,
      p95Ms: measured.length
        ? computePercentile(
            measured.map((a) => a.p95Ms ?? a.avgMs),
            95
          )
        : null,
      measuredApps: measured.length,
    },
    departments,
    timeline,
    apps: appRows,
  };
}

async function getResponseTimeReport({ range: rawRangeInput = "24h", opd = "" } = {}, db = prisma) {
  const rawRange = String(rawRangeInput || "24h").toLowerCase();
  const range = ["24h", "7d", "30d"].includes(rawRange) ? rawRange : "24h";
  const opdFilter = String(opd || "").trim();

  const allApps = await db.application.findMany({
    include: { department: true },
    orderBy: { name: "asc" },
  });

  const departments = extractDepartments(allApps);
  const apps = allApps.filter((a) => matchesOpd(a, opdFilter));
  const appIds = apps.map((a) => a.id);
  const appIdSet = new Set(appIds);

  const perAppBuckets = new Map();
  const globalBuckets = new Map();

  if (range === "24h") {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows =
      appIds.length > 0 && typeof db.$queryRaw === "function"
        ? await db.$queryRaw`
            SELECT
              "application_id",
              TO_CHAR(("checked_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:00') AS "bucket_key",
              TO_CHAR(("checked_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta', 'HH24') || ':00' AS "hour_label",
              ROUND(AVG("response_time_ms"))::int AS "avg_ms",
              MAX("response_time_ms")::int AS "max_ms",
              ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "response_time_ms"))::int AS "p95_ms"
            FROM "monitoring_logs"
            WHERE "checked_at" >= (${since}::timestamptz AT TIME ZONE 'UTC')
              AND "response_time_ms" IS NOT NULL
              AND "response_time_ms" > 0
              AND "application_id" = ANY(${appIds}::int[])
            GROUP BY "application_id", "bucket_key", "hour_label"
            ORDER BY "bucket_key" ASC
          `
        : [];

    for (const row of rows || []) {
      const appId = Number(row.application_id);
      if (!appIdSet.has(appId)) continue;
      const label = String(row.hour_label || "");
      const bucketKey = String(row.bucket_key || label);
      const avgMs = row.avg_ms != null ? Number(row.avg_ms) : null;
      const maxMs = row.max_ms != null ? Number(row.max_ms) : avgMs;
      const p95Ms = row.p95_ms != null ? Number(row.p95_ms) : avgMs;
      if (!label || (avgMs == null && maxMs == null && p95Ms == null)) continue;

      if (!perAppBuckets.has(appId)) perAppBuckets.set(appId, []);
      perAppBuckets.get(appId).push({ bucketKey, label, avgMs, maxMs, p95Ms });

      if (!globalBuckets.has(bucketKey)) {
        globalBuckets.set(bucketKey, { label, avgs: [], maxs: [], p95s: [] });
      }
      const gb = globalBuckets.get(bucketKey);
      if (avgMs != null) gb.avgs.push(avgMs);
      if (maxMs != null) gb.maxs.push(maxMs);
      if (p95Ms != null) gb.p95s.push(p95Ms);
    }

    return buildResponseTimePayload(range, departments, apps, perAppBuckets, globalBuckets, true);
  }

  const days = range === "7d" ? 7 : 30;
  const since = getWibStartDate(days);

  const summaries =
    appIds.length > 0
      ? await db.uptimeDailySummary.findMany({
          where: { date: { gte: since }, applicationId: { in: appIds } },
          orderBy: { date: "asc" },
        })
      : [];

  for (const s of summaries || []) {
    if (!appIdSet.has(s.applicationId)) continue;
    const label = getWibDateKey(s.date);
    if (!label) continue;
    const avg = s.avgResponseMs != null ? Number(s.avgResponseMs) : null;
    const max = s.maxResponseMs != null ? Number(s.maxResponseMs) : avg;
    const p95 = s.p95ResponseMs != null ? Number(s.p95ResponseMs) : avg;
    if (avg == null && max == null && p95 == null) continue;

    if (!perAppBuckets.has(s.applicationId)) perAppBuckets.set(s.applicationId, []);
    perAppBuckets.get(s.applicationId).push({ bucketKey: label, label, avgMs: avg, maxMs: max, p95Ms: p95 });

    if (!globalBuckets.has(label)) globalBuckets.set(label, { label, avgs: [], maxs: [], p95s: [] });
    const gb = globalBuckets.get(label);
    if (avg != null) gb.avgs.push(avg);
    if (max != null) gb.maxs.push(max);
    if (p95 != null) gb.p95s.push(p95);
  }

  return buildResponseTimePayload(range, departments, apps, perAppBuckets, globalBuckets, false);
}

async function getDisruptionsReport({ months: rawMonths = 6, opd = "" } = {}, db = prisma) {
  const months = Math.min(12, Math.max(1, Number.parseInt(String(rawMonths || "6"), 10) || 6));
  const opdFilter = String(opd || "").trim().toLowerCase();

  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - months);

  const rows = await db.incident.findMany({
    where: { createdAt: { gte: since } },
    include: { application: { include: { department: true } } },
    orderBy: { createdAt: "desc" },
  });

  const filtered = rows.filter((r) => {
    if (!opdFilter || opdFilter === "all") return true;
    const code = String(r.application?.department?.code || "").toLowerCase();
    const name = String(r.application?.department?.name || r.opdName || "").toLowerCase();
    return code === opdFilter || name.includes(opdFilter);
  });

  const monthlyMap = new Map();
  const causeMap = new Map();

  for (const r of filtered) {
    const monthInfo = getWibMonthKey(r.createdAt);
    if (monthInfo) {
      if (!monthlyMap.has(monthInfo.key)) {
        monthlyMap.set(monthInfo.key, {
          key: monthInfo.key,
          month: monthInfo.label,
          total: 0,
          nonAktif: 0,
          pulih: 0,
        });
      }
      const bucket = monthlyMap.get(monthInfo.key);
      bucket.total += 1;
      const isResolved =
        String(r.status || "").toLowerCase() === "resolved" || r.status === "Selesai";
      if (isResolved) bucket.pulih += 1;
      else bucket.nonAktif += 1;
    }

    const cause = String(r.rootCause || r.cause || "Respons Server Gagal / Timeout")
      .trim()
      .slice(0, 60);
    causeMap.set(cause, (causeMap.get(cause) || 0) + 1);
  }

  const monthlyTrend = [...monthlyMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  const topCauses = [...causeMap.entries()]
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const resolvedCount = filtered.filter(
    (r) => String(r.status || "").toLowerCase() === "resolved" || r.status === "Selesai"
  ).length;
  const activeNonAktifCount = filtered.length - resolvedCount;

  const events = filtered.map((r) => {
    const isResolved =
      String(r.status || "").toLowerCase() === "resolved" || r.status === "Selesai";
    return {
      id: String(r.id),
      ticketNumber: r.ticketNumber || `EVT-${String(r.id).padStart(4, "0")}`,
      appName: r.application?.name || `Aplikasi #${r.applicationId}`,
      opdCode: r.application?.department?.code || "jabar",
      opdName: r.application?.department?.name || r.opdName || "Pemprov Jabar",
      serviceStatus: isResolved ? "ACTIVE" : "INACTIVE",
      severity: String(r.severity || "CRITICAL").toLowerCase(),
      cause: r.rootCause || r.cause || "Layanan tidak merespons pengecekan HTTP",
      duration: r.duration || (isResolved ? "Pulih" : "Sedang Non-Aktif"),
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt || null,
    };
  });

  return {
    months,
    generatedAt: new Date().toISOString(),
    summary: {
      totalEvents: filtered.length,
      currentlyInactive: activeNonAktifCount,
      recoveredCount: resolvedCount,
      recoveryRatePercent:
        filtered.length > 0 ? Number(((resolvedCount / filtered.length) * 100).toFixed(1)) : 100,
    },
    monthlyTrend,
    topCauses,
    events,
  };
}

async function getStatusTrendReport({ days: rawDaysInput = 7 } = {}, db = prisma) {
  const rawDays = Number.parseInt(String(rawDaysInput || "7"), 10);
  const days = rawDays === 30 ? 30 : 7;
  const since = getWibStartDate(days);

  const [summaries, apps] = await Promise.all([
    db.uptimeDailySummary.findMany({
      where: { date: { gte: since } },
      orderBy: { date: "asc" },
    }),
    db.application.findMany({ select: { id: true, status: true } }),
  ]);

  const byDate = new Map();
  for (const s of summaries || []) {
    const key = getWibDateKey(s.date);
    if (!key) continue;
    if (!byDate.has(key)) {
      byDate.set(key, { date: key, online: 0, warning: 0, offline: 0, pctSum: 0, count: 0 });
    }
    const bucket = byDate.get(key);
    const pct = Number(s.uptimePercentage ?? 0);
    const failed = Math.max(0, Number(s.totalChecks || 0) - Number(s.successfulChecks || 0));
    if (pct >= 99 && failed === 0) bucket.online += 1;
    else if (pct >= 90) bucket.warning += 1;
    else bucket.offline += 1;
    bucket.pctSum += pct;
    bucket.count += 1;
  }

  const todayKey = getWibDateKey(new Date());
  if (todayKey && !byDate.has(todayKey) && apps.length > 0) {
    const online = apps.filter(
      (a) => !a.status || a.status === "ONLINE" || a.status === "NORMAL"
    ).length;
    const warning = apps.filter((a) => a.status === "WARNING").length;
    const offline = apps.filter((a) => a.status === "OFFLINE" || a.status === "CRITICAL").length;
    byDate.set(todayKey, {
      date: todayKey,
      online,
      warning,
      offline,
      pctSum: apps.length > 0 ? (online / apps.length) * 100 : 0,
      count: 1,
    });
  }

  const points = [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({
      date: p.date,
      label: p.date.slice(5),
      online: p.online,
      warning: p.warning,
      offline: p.offline,
      avgUptimePercent: p.count > 0 ? Number((p.pctSum / p.count).toFixed(2)) : null,
    }));

  return { days, generatedAt: new Date().toISOString(), points };
}

module.exports = {
  calculateSlaMetrics,
  getUptimeReport,
  getResponseTimeReport,
  getDisruptionsReport,
  getStatusTrendReport,
};
