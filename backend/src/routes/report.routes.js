const express = require("express");
const router = express.Router();
const prisma = require("../shared/db/prisma");
const { authenticateToken } = require("../shared/middlewares/auth");

const DEFAULT_SLA_TARGET = 99.5;
const AT_RISK_MARGIN = 0.5;
const SLA_FORMULA = "(Cek Berhasil / Total Cek) × 100%";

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

function getDateKey(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

function getWibStartDate(daysBack) {
  const wibNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  wibNow.setUTCHours(0, 0, 0, 0);
  wibNow.setUTCDate(wibNow.getUTCDate() - (daysBack - 1));
  return new Date(wibNow.toISOString().slice(0, 10) + "T00:00:00.000Z");
}

function computePercentile(values, percentile) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1));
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

// GET /api/reports/uptime?days=30&opd=&slaStatus=&search=
router.get("/uptime", authenticateToken, async (req, res, next) => {
  try {
    const rawDays = Number.parseInt(String(req.query.days || "30"), 10);
    const periodDays = [7, 30, 90].includes(rawDays) ? rawDays : 30;
    const opdFilter = String(req.query.opd || "").trim();
    const slaStatusFilter = String(req.query.slaStatus || "all").trim().toLowerCase();
    const search = String(req.query.search || "").trim().toLowerCase();

    const startDate = getWibStartDate(periodDays);

    const [allApps, summaries, inactiveEvents] = await Promise.all([
      prisma.application.findMany({
        include: { department: true },
        orderBy: { name: "asc" },
      }),
      prisma.uptimeDailySummary.findMany({
        where: { date: { gte: startDate } },
      }),
      prisma.incident.findMany({
        where: { createdAt: { gte: startDate } },
        select: { applicationId: true },
      }),
    ]);

    const summaryByApp = new Map();
    for (const s of summaries) {
      const prev = summaryByApp.get(s.applicationId) || { totalChecks: 0, successfulChecks: 0 };
      prev.totalChecks += Number(s.totalChecks || 0);
      prev.successfulChecks += Number(s.successfulChecks || 0);
      summaryByApp.set(s.applicationId, prev);
    }

    const inactiveCountByApp = new Map();
    for (const ev of inactiveEvents) {
      inactiveCountByApp.set(ev.applicationId, (inactiveCountByApp.get(ev.applicationId) || 0) + 1);
    }

    const deptMap = new Map();
    for (const app of allApps) {
      if (app.department?.code) {
        deptMap.set(app.department.code.toLowerCase(), {
          code: app.department.code.toLowerCase(),
          name: app.department.name,
        });
      }
    }

    const filteredApps = allApps.filter((app) => {
      if (!matchesOpd(app, opdFilter)) return false;
      if (search) {
        const hay = `${app.name || ""} ${app.url || ""} ${app.department?.name || ""} ${app.department?.code || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const computedItems = filteredApps.map((app) => {
      const agg = summaryByApp.get(app.id) || { totalChecks: 0, successfulChecks: 0 };
      const metrics = calculateSlaMetrics({
        totalChecks: agg.totalChecks,
        successfulChecks: agg.successfulChecks,
        slaTargetPercent: app.slaTargetPercent ?? DEFAULT_SLA_TARGET,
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

    // Summary calculated over OPD/search-scoped apps before SLA-tab narrowing
    const measuredItems = computedItems.filter((item) => item.totalChecks > 0 && item.uptimePercent !== null);
    const avgUptimePercent =
      measuredItems.length > 0
        ? Number(
            (measuredItems.reduce((acc, item) => acc + item.uptimePercent, 0) / measuredItems.length).toFixed(2)
          )
        : null;

    const compliantCount = computedItems.filter((i) => i.slaStatus === "compliant").length;
    const atRiskCount = computedItems.filter((i) => i.slaStatus === "at_risk").length;
    const breachedCount = computedItems.filter((i) => i.slaStatus === "breached").length;
    const unmeasuredCount = computedItems.filter((i) => i.slaStatus === "unmeasured").length;

    // Exclude unmeasured (totalChecks === 0) AND MAINTENANCE from lowestUptime ranking
    const eligibleForLowest = measuredItems.filter((i) => i.serviceStatus !== "MAINTENANCE");
    eligibleForLowest.sort((a, b) => a.uptimePercent - b.uptimePercent || b.totalChecks - a.totalChecks);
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

    return res.json({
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
        defaultTargetPercent: DEFAULT_SLA_TARGET,
        atRiskMarginPercent: AT_RISK_MARGIN,
        formula: SLA_FORMULA,
      },
      departments: [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
      items,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reports/response-time?range=24h|7d|30d&opd=
router.get("/response-time", authenticateToken, async (req, res, next) => {
  try {
    const rawRange = String(req.query.range || "24h").toLowerCase();
    const range = ["24h", "7d", "30d"].includes(rawRange) ? rawRange : "24h";
    const opdFilter = String(req.query.opd || "").trim();

    const allApps = await prisma.application.findMany({
      include: { department: true },
      orderBy: { name: "asc" },
    });

    const deptMap = new Map();
    for (const app of allApps) {
      if (app.department?.code) {
        deptMap.set(app.department.code.toLowerCase(), {
          code: app.department.code.toLowerCase(),
          name: app.department.name,
        });
      }
    }

    const apps = allApps.filter((a) => matchesOpd(a, opdFilter));
    const appIdSet = new Set(apps.map((a) => a.id));

    const perAppBuckets = new Map();
    const globalBuckets = new Map();

    if (range === "24h") {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const logs =
        prisma.monitoringLog?.findMany && appIdSet.size > 0
          ? await prisma.monitoringLog.findMany({
              where: {
                checkedAt: { gte: since },
                applicationId: { in: [...appIdSet] },
              },
              select: { applicationId: true, responseTimeMs: true, checkedAt: true },
              orderBy: { checkedAt: "asc" },
            })
          : [];

      for (const log of logs) {
        if (!appIdSet.has(log.applicationId)) continue;
        const ms = Number(log.responseTimeMs);
        if (!Number.isFinite(ms) || ms <= 0) continue;

        const wib = new Date(new Date(log.checkedAt).getTime() + 7 * 60 * 60 * 1000);
        const label = `${String(wib.getUTCHours()).padStart(2, "0")}:00`;

        if (!perAppBuckets.has(log.applicationId)) perAppBuckets.set(log.applicationId, []);
        perAppBuckets.get(log.applicationId).push({ label, ms });

        if (!globalBuckets.has(label)) globalBuckets.set(label, []);
        globalBuckets.get(label).push(ms);
      }

      const appRows = apps.map((app) => {
        const samples = perAppBuckets.get(app.id) || [];
        const vals = samples.map((s) => s.ms);
        const avgMs = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : app.lastLatencyMs ?? null;
        const maxMs = vals.length ? Math.max(...vals) : app.lastLatencyMs ?? null;
        const p95Ms = vals.length ? computePercentile(vals, 95) : app.lastLatencyMs ?? null;

        const byLabel = new Map();
        for (const s of samples) {
          if (!byLabel.has(s.label)) byLabel.set(s.label, []);
          byLabel.get(s.label).push(s.ms);
        }
        const series = [...byLabel.entries()].map(([label, arr]) => ({
          label,
          avgMs: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
          maxMs: Math.max(...arr),
          p95Ms: computePercentile(arr, 95),
        }));

        return {
          id: app.id,
          name: app.name,
          url: app.url,
          opdCode: app.department?.code || "jabar",
          opdName: app.department?.name || "Pemprov Jabar",
          serviceStatus: toServiceStatus(app.status),
          avgMs,
          maxMs,
          p95Ms,
          currentLatencyMs: app.lastLatencyMs ?? null,
          series,
        };
      });

      const timeline = [...globalBuckets.entries()].map(([label, arr]) => ({
        label,
        avgMs: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
        maxMs: Math.max(...arr),
        p95Ms: computePercentile(arr, 95),
      }));

      const measured = appRows.filter((a) => a.avgMs != null);
      return res.json({
        range,
        generatedAt: new Date().toISOString(),
        summary: {
          avgMs: measured.length ? Math.round(measured.reduce((acc, a) => acc + a.avgMs, 0) / measured.length) : null,
          maxMs: measured.length ? Math.max(...measured.map((a) => a.maxMs ?? 0)) : null,
          p95Ms: measured.length ? computePercentile(measured.map((a) => a.p95Ms ?? a.avgMs), 95) : null,
          measuredApps: measured.length,
        },
        departments: [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
        timeline,
        apps: appRows,
      });
    }

    // 7d or 30d from uptime_daily_summaries (avgResponseMs / maxResponseMs / p95ResponseMs)
    const days = range === "7d" ? 7 : 30;
    const since = getWibStartDate(days);

    const summaries = await prisma.uptimeDailySummary.findMany({
      where: { date: { gte: since } },
      orderBy: { date: "asc" },
    });

    for (const s of summaries) {
      if (!appIdSet.has(s.applicationId)) continue;
      const label = getDateKey(s.date);
      if (!label) continue;
      const avg = s.avgResponseMs != null ? Number(s.avgResponseMs) : null;
      const max = s.maxResponseMs != null ? Number(s.maxResponseMs) : avg;
      const p95 = s.p95ResponseMs != null ? Number(s.p95ResponseMs) : avg;
      if (avg == null && max == null && p95 == null) continue;

      if (!perAppBuckets.has(s.applicationId)) perAppBuckets.set(s.applicationId, []);
      perAppBuckets.get(s.applicationId).push({ label, avgMs: avg, maxMs: max, p95Ms: p95 });

      if (!globalBuckets.has(label)) globalBuckets.set(label, { avgs: [], maxs: [], p95s: [] });
      const gb = globalBuckets.get(label);
      if (avg != null) gb.avgs.push(avg);
      if (max != null) gb.maxs.push(max);
      if (p95 != null) gb.p95s.push(p95);
    }

    const appRows = apps.map((app) => {
      const series = perAppBuckets.get(app.id) || [];
      const avgs = series.map((s) => s.avgMs).filter((v) => v != null);
      const maxs = series.map((s) => s.maxMs).filter((v) => v != null);
      const p95s = series.map((s) => s.p95Ms).filter((v) => v != null);

      return {
        id: app.id,
        name: app.name,
        url: app.url,
        opdCode: app.department?.code || "jabar",
        opdName: app.department?.name || "Pemprov Jabar",
        serviceStatus: toServiceStatus(app.status),
        avgMs: avgs.length ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : null,
        maxMs: maxs.length ? Math.max(...maxs) : null,
        p95Ms: p95s.length ? Math.max(...p95s) : null,
        currentLatencyMs: app.lastLatencyMs ?? null,
        series,
      };
    });

    const timeline = [...globalBuckets.entries()].map(([label, gb]) => ({
      label,
      avgMs: gb.avgs.length ? Math.round(gb.avgs.reduce((a, b) => a + b, 0) / gb.avgs.length) : null,
      maxMs: gb.maxs.length ? Math.max(...gb.maxs) : null,
      p95Ms: gb.p95s.length ? Math.round(gb.p95s.reduce((a, b) => a + b, 0) / gb.p95s.length) : null,
    }));

    const measured = appRows.filter((a) => a.avgMs != null);
    return res.json({
      range,
      generatedAt: new Date().toISOString(),
      summary: {
        avgMs: measured.length ? Math.round(measured.reduce((acc, a) => acc + a.avgMs, 0) / measured.length) : null,
        maxMs: measured.length ? Math.max(...measured.map((a) => a.maxMs ?? 0)) : null,
        p95Ms: measured.length ? computePercentile(measured.map((a) => a.p95Ms ?? a.avgMs), 95) : null,
        measuredApps: measured.length,
      },
      departments: [...deptMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
      timeline,
      apps: appRows,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reports/disruptions?months=6&opd=
router.get("/disruptions", authenticateToken, async (req, res, next) => {
  try {
    const months = Math.min(12, Math.max(1, Number.parseInt(String(req.query.months || "6"), 10) || 6));
    const opdFilter = String(req.query.opd || "").trim().toLowerCase();

    const since = new Date();
    since.setMonth(since.getMonth() - months);

    const rows = await prisma.incident.findMany({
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

    const monthLabels = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthlyMap = new Map();
    const causeMap = new Map();

    for (const r of filtered) {
      const dt = new Date(r.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const label = `${monthLabels[dt.getMonth()]} ${dt.getFullYear()}`;
      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { key, month: label, total: 0, nonAktif: 0, pulih: 0 });
      }
      const bucket = monthlyMap.get(key);
      bucket.total += 1;
      const isResolved = String(r.status || "").toLowerCase() === "resolved" || r.status === "Selesai";
      if (isResolved) bucket.pulih += 1;
      else bucket.nonAktif += 1;

      const cause = String(r.rootCause || r.cause || "Respons Server Gagal / Timeout").trim().slice(0, 60);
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
      const isResolved = String(r.status || "").toLowerCase() === "resolved" || r.status === "Selesai";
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

    return res.json({
      months,
      generatedAt: new Date().toISOString(),
      summary: {
        totalEvents: filtered.length,
        currentlyInactive: activeNonAktifCount,
        recoveredCount: resolvedCount,
        recoveryRatePercent: filtered.length > 0 ? Number(((resolvedCount / filtered.length) * 100).toFixed(1)) : 100,
      },
      monthlyTrend,
      topCauses,
      events,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reports/trend?days=7|30
router.get("/trend", authenticateToken, async (req, res, next) => {
  try {
    const rawDays = Number.parseInt(String(req.query.days || "7"), 10);
    const days = rawDays === 30 ? 30 : 7;

    const since = getWibStartDate(days);

    const [summaries, apps] = await Promise.all([
      prisma.uptimeDailySummary.findMany({
        where: { date: { gte: since } },
        orderBy: { date: "asc" },
      }),
      prisma.application.findMany({ select: { id: true, status: true } }),
    ]);

    const byDate = new Map();
    for (const s of summaries) {
      const key = getDateKey(s.date);
      if (!key) continue;
      if (!byDate.has(key)) byDate.set(key, { date: key, online: 0, warning: 0, offline: 0, pctSum: 0, count: 0 });
      const bucket = byDate.get(key);
      const pct = Number(s.uptimePercentage ?? 0);
      const failed = Math.max(0, Number(s.totalChecks || 0) - Number(s.successfulChecks || 0));
      if (pct >= 99 && failed === 0) bucket.online += 1;
      else if (pct >= 90) bucket.warning += 1;
      else bucket.offline += 1;
      bucket.pctSum += pct;
      bucket.count += 1;
    }

    const todayKey = getDateKey(new Date());
    if (!byDate.has(todayKey) && apps.length > 0) {
      const online = apps.filter((a) => !a.status || a.status === "ONLINE" || a.status === "NORMAL").length;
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

    return res.json({ days, generatedAt: new Date().toISOString(), points });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.calculateSlaMetrics = calculateSlaMetrics;
