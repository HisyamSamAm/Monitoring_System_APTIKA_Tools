"use client";

import { useMemo } from "react";

import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import type { StatusMetric } from "@/shared/types/common";
import { StatusEventTable } from "@/features/status-events/StatusEventTable";
import { TopUptimeWidget } from "@/features/applications/TopUptimeWidget";
import { DashboardOpdSummary } from "@/features/opd/OpdSummaryGrid";
import { StatusCard } from "./StatusCard";
import { StatusDonutChart } from "./StatusDonutChart";
import { StatusTrendChart } from "./StatusTrendChart";

export function DashboardOverview() {
  const { user } = useAuth();
  const { applications } = useMonitoringData();

  const appMetrics = useMemo<StatusMetric[]>(() => {
    const total = applications.length;
    const online = applications.filter(
      (a: any) => !a.status || a.status === "ONLINE" || a.status === "NORMAL"
    ).length;
    const warning = applications.filter((a: any) => a.status === "WARNING").length;
    const offline = applications.filter(
      (a: any) => a.status === "OFFLINE" || a.status === "CRITICAL"
    ).length;
    const maintenance = applications.filter((a: any) => a.status === "MAINTENANCE").length;

    const onlinePct = total > 0 ? ((online / total) * 100).toFixed(2) : "0";
    const offlinePct = total > 0 ? ((offline / total) * 100).toFixed(2) : "0";

    return [
      {
        key: "total",
        label: "Total Aplikasi",
        value: String(total),
        subLabel: "Semua layanan terdaftar di Jabar",
        subtext: "Semua layanan terdaftar di Jabar",
        variant: "neutral",
      },
      {
        key: "online",
        label: "Aktif (Online)",
        value: String(online),
        subLabel: `${onlinePct}% beroperasi aktif`,
        subtext: `${onlinePct}% beroperasi aktif`,
        variant: "online",
      },
      {
        key: "warning",
        label: "Peringatan (Warning)",
        value: String(warning),
        subLabel: "Respons lambat / perlu perhatian",
        subtext: "Respons lambat / perlu perhatian",
        variant: "warning",
      },
      {
        key: "offline",
        label: "Non-Aktif (Offline)",
        value: String(offline),
        subLabel: `${offlinePct}% layanan non-aktif`,
        subtext: `${offlinePct}% layanan non-aktif`,
        variant: "offline",
      },
      {
        key: "maintenance",
        label: "Pemeliharaan",
        value: String(maintenance),
        subLabel:
          maintenance > 0
            ? `${maintenance} layanan dalam pemeliharaan`
            : "Tidak ada layanan pemeliharaan",
        subtext:
          maintenance > 0
            ? `${maintenance} layanan dalam pemeliharaan`
            : "Tidak ada layanan pemeliharaan",
        variant: "maintenance",
      },
    ];
  }, [applications]);

  const onlineCount = Number(appMetrics.find((m) => m.key === "online")?.value || 0);
  const totalCount = Number(appMetrics.find((m) => m.key === "total")?.value || 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">
            Selamat datang, {user?.name || "Operator"} 👋
          </h1>
          <p className="mt-0.5 text-xs text-ink/55">
            Monitoring ketersediaan, performa server, dan status layanan digital Pemerintah Provinsi
            Jawa Barat secara realtime.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-sm">
          <span className="h-2 w-2 rounded-full bg-status-online motion-safe:animate-ping" />
          {onlineCount} / {totalCount} Layanan Aktif
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {appMetrics.map((metric) => (
          <StatusCard key={metric.key} metric={metric} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <StatusTrendChart title="Grafik Status Aplikasi" appMetrics={appMetrics} />
        </div>
        <div className="lg:col-span-1">
          <StatusDonutChart appMetrics={appMetrics} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <StatusEventTable limit={5} />
        </div>
        <div className="lg:col-span-1">
          <TopUptimeWidget limit={6} />
        </div>
      </div>

      <DashboardOpdSummary />
    </>
  );
}
