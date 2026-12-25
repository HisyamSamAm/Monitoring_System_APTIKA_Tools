"use client";

import { useMemo } from "react";
import Link from "next/link";

import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";
import { computeSslInfo } from "@/features/ssl/ssl-utils";
import type { ServiceUiStatus, UptimeService } from "./types";

export const STATUS_VISUAL_CONFIG: Record<ServiceUiStatus, { dot: string; bar: string }> = {
  online: { dot: "bg-status-online", bar: "bg-status-online" },
  warning: { dot: "bg-status-warning", bar: "bg-status-warning" },
  offline: { dot: "bg-status-offline", bar: "bg-status-offline" },
  maintenance: { dot: "bg-status-maintenance", bar: "bg-status-maintenance" },
};

export function useLiveUptimeServices() {
  const { applications, refreshAll } = useMonitoringData();

  const services = useMemo<UptimeService[]>(() => {
    return applications.map((app: any) => {
      const statusRaw = app.status ? String(app.status).toUpperCase() : "ONLINE";
      let statusStr: ServiceUiStatus = "online";
      if (["WARNING", "DEGRADED"].includes(statusRaw)) statusStr = "warning";
      if (["OFFLINE", "CRITICAL", "DOWN"].includes(statusRaw)) statusStr = "offline";
      if (statusRaw === "MAINTENANCE") statusStr = "maintenance";

      const uptime =
        app.uptimePercent != null
          ? Number(app.uptimePercent)
          : app.uptimePercentage != null
            ? Number(app.uptimePercentage)
            : null;
      const currentLatency =
        app.lastLatencyMs != null
          ? Number(app.lastLatencyMs)
          : app.latency != null
            ? Number(app.latency)
            : app.avgResponseMs != null
              ? Number(app.avgResponseMs)
              : null;

      const sslInfo = computeSslInfo(app.sslValidTo);
      const history30d =
        Array.isArray(app.history30d) && app.history30d.length > 0 ? app.history30d : [];

      return {
        id: String(app.id),
        name: app.name || "Unknown App",
        opdName: app.department?.name || "Pemprov Jabar",
        opdCode: app.department?.code || "JBR",
        url: app.url || "",
        status: statusStr,
        intervalSeconds: Number(app.intervalSeconds || 300),
        slaTargetPercent: Number(app.slaTargetPercent ?? 99.5),
        expectedKeyword: app.expectedKeyword ?? null,
        followRedirects: app.followRedirects !== false,
        isWafProtected: Boolean(app.isWafProtected),
        lastCheckReason: app.lastCheckReason || "",
        uptime30Days: uptime,
        currentLatencyMs: currentLatency,
        sslStatus: sslInfo.status,
        sslExpiryDays: sslInfo.daysLeft,
        history30d,
      };
    });
  }, [applications]);

  return { services, refresh: refreshAll };
}

interface TopUptimeProps {
  limit?: number;
}

export function TopUptimeWidget({ limit = 6 }: TopUptimeProps) {
  const { services } = useLiveUptimeServices();

  const displayed = useMemo(
    () =>
      [...services]
        .sort((a, b) => (b.uptime30Days ?? -1) - (a.uptime30Days ?? -1))
        .slice(0, limit),
    [services, limit]
  );

  return (
    <div className="flex h-full flex-col rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
      <div className="flex items-center justify-between px-5 pb-3 pt-4">
        <h2 className="text-sm font-semibold text-ink">Top Service Uptime</h2>
        <Link href="/applications" className="text-xs font-semibold text-brand hover:underline">
          Lihat Semua
        </Link>
      </div>

      <div className="flex-1 divide-y divide-hairline overflow-hidden px-5 pb-4">
        {displayed.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-ink-muted">
            Memuat data...
          </div>
        ) : (
          displayed.map((srv) => {
            const st = STATUS_VISUAL_CONFIG[srv.status];
            const barWidth =
              srv.uptime30Days == null ? 0 : Math.max(0, Math.min(100, srv.uptime30Days));

            return (
              <div
                key={srv.id}
                className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface-muted/60"
              >
                <span className={cn("h-2 w-2 shrink-0 rounded-full", st.dot)} />
                <span className="flex-1 truncate text-xs font-medium text-ink">
                  {srv.name.replace(/\s*\(.*?\)/g, "").trim()}
                </span>
                <div className="h-2 w-28 shrink-0 overflow-hidden rounded-full border border-hairline bg-surface-muted">
                  <div
                    className={cn("h-full rounded-full transition-all duration-500", st.bar)}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <span className="w-14 shrink-0 text-right font-mono text-[11px] font-bold text-ink tabular-nums">
                  {srv.uptime30Days == null ? "—" : `${srv.uptime30Days.toFixed(2)}%`}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
