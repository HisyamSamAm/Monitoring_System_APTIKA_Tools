import type { ApplicationRecord } from "@/features/applications/types";
import type { OpdSummary } from "./types";

export function aggregateOpdSummaries(apps: ApplicationRecord[]): OpdSummary[] {
  if (!apps || apps.length === 0) return [];

  const grouped: Record<
    string,
    {
      code: string;
      name: string;
      totalApps: number;
      onlineApps: number;
      warningApps: number;
      offlineApps: number;
      totalLatency: number;
      latencyCount: number;
      totalUptime: number;
      uptimeCount: number;
      appsList: string[];
    }
  > = {};

  for (const app of apps) {
    const deptCode = app.department?.code || "jabar";
    const deptName = app.department?.name || "Pemerintah Provinsi Jawa Barat";
    if (!grouped[deptCode]) {
      grouped[deptCode] = {
        code: deptCode,
        name: deptName,
        totalApps: 0,
        onlineApps: 0,
        warningApps: 0,
        offlineApps: 0,
        totalLatency: 0,
        latencyCount: 0,
        totalUptime: 0,
        uptimeCount: 0,
        appsList: [],
      };
    }

    const bucket = grouped[deptCode];
    bucket.totalApps += 1;
    bucket.appsList.push(app.name);

    const status = String(app.status || "ONLINE").toUpperCase();
    if (status === "ONLINE" || status === "NORMAL") bucket.onlineApps += 1;
    else if (status === "WARNING") bucket.warningApps += 1;
    else if (status === "OFFLINE" || status === "CRITICAL" || status === "DOWN") {
      bucket.offlineApps += 1;
    }

    const latency = app.lastLatencyMs ?? app.latency ?? null;
    if (latency != null && Number.isFinite(Number(latency))) {
      bucket.totalLatency += Number(latency);
      bucket.latencyCount += 1;
    }

    if (app.uptimePercent != null && Number.isFinite(Number(app.uptimePercent))) {
      bucket.totalUptime += Number(app.uptimePercent);
      bucket.uptimeCount += 1;
    }
  }

  return Object.values(grouped)
    .map((opd): OpdSummary => {
      const avgLatencyMs =
        opd.latencyCount > 0 ? Math.round(opd.totalLatency / opd.latencyCount) : null;
      const avgUptime = opd.uptimeCount > 0 ? opd.totalUptime / opd.uptimeCount : null;
      const healthStatus: OpdSummary["healthStatus"] =
        opd.offlineApps > 0 ? "critical" : opd.warningApps > 0 ? "warning" : "healthy";

      return {
        code: opd.code,
        name: opd.name,
        totalApps: opd.totalApps,
        onlineApps: opd.onlineApps,
        warningApps: opd.warningApps,
        offlineApps: opd.offlineApps,
        avgLatencyMs,
        avgUptime,
        healthStatus,
        appsList: opd.appsList,
      };
    })
    .sort((a, b) => {
      if (b.offlineApps !== a.offlineApps) return b.offlineApps - a.offlineApps;
      if (b.warningApps !== a.warningApps) return b.warningApps - a.warningApps;
      return b.totalApps - a.totalApps;
    });
}
