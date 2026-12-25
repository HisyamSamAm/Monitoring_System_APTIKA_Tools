"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";

import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";
import type { StatusMetric } from "@/shared/types/common";
import { StatusEventTable } from "@/features/status-events/StatusEventTable";
import { fetchStatusTrend } from "./api";
import { computeDashboardTelemetry, getWibGreeting } from "./dashboard-telemetry";
import { SparklineKpiGrid } from "./SparklineKpiGrid";
import { StatusTrendChart, type TrendRangeOption } from "./StatusTrendChart";
import { OpdStabilityHeatmap } from "./OpdStabilityHeatmap";
import { SlaRadialGaugeCard } from "./SlaRadialGaugeCard";
import type { TrendPoint } from "./types";

export function DashboardOverview() {
  const { user } = useAuth();
  const { applications, statusEvents, opdCount, refreshAll } = useMonitoringData();

  const [range, setRange] = useState<TrendRangeOption>("7d");
  const [trendPoints, setTrendPoints] = useState<TrendPoint[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [greeting, setGreeting] = useState("Selamat Datang");

  useEffect(() => {
    setGreeting(getWibGreeting(new Date()));
  }, []);

  useEffect(() => {
    let active = true;
    const days: 7 | 30 = range === "30d" ? 30 : 7;
    fetchStatusTrend(days)
      .then((pts) => {
        if (active) setTrendPoints(pts);
      })
      .catch(() => {
        if (active) setTrendPoints([]);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const telemetry = useMemo(
    () => computeDashboardTelemetry(applications, trendPoints),
    [applications, trendPoints]
  );

  const appMetrics = useMemo<StatusMetric[]>(
    () => [
      { key: "total", label: "Total Aplikasi", value: String(telemetry.total), subLabel: "", variant: "neutral" },
      { key: "online", label: "Aktif", value: String(telemetry.online), subLabel: "", variant: "online" },
      { key: "warning", label: "Peringatan", value: String(telemetry.warning), subLabel: "", variant: "warning" },
      { key: "offline", label: "Non-Aktif", value: String(telemetry.offline), subLabel: "", variant: "offline" },
      { key: "maintenance", label: "Pemeliharaan", value: String(telemetry.maintenance), subLabel: "", variant: "maintenance" },
    ],
    [telemetry]
  );

  const handleManualCheck = async () => {
    setIsRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <>
      {/* Editorial Greeting & Quick Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-[-0.03em] text-ink sm:text-[26px]">
            {greeting}, {user?.name || "NOC Jabar"}
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            <span className="font-semibold text-ink tabular-nums">{telemetry.online}</span> layanan aktif ·{" "}
            <span className="font-semibold text-status-offline tabular-nums">{telemetry.offline}</span> non-aktif ·{" "}
            <span className="font-semibold text-status-warning tabular-nums">{telemetry.slowCount}</span> latensi tinggi — pemantauan otomatis 5 menit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-surface p-1 shadow-soft dark:border dark:border-subtle">
            {(["7d", "30d"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setRange(opt)}
                className={cn(
                  "rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors",
                  range === opt
                    ? "bg-ink text-surface shadow-sm"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {opt === "7d" ? "7H" : "30H"}
              </button>
            ))}
          </div>

          <Link
            href="/reports/export"
            className="inline-flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-soft transition-colors hover:bg-surface-muted dark:border dark:border-subtle"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Ekspor
          </Link>

          <button
            type="button"
            onClick={handleManualCheck}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
              aria-hidden="true"
            />
            {isRefreshing ? "Menyegarkan..." : "Cek Semua"}
          </button>
        </div>
      </div>

      {/* Row 1: 4 Edge-to-Edge Wave Sparkline KPI Cards */}
      <SparklineKpiGrid telemetry={telemetry} />

      {/* Row 2: Bespoke CodeXr Chart Trio (No 3D Map, No Redundant Donut) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <StatusTrendChart
            appMetrics={appMetrics}
            range={range}
            onRangeChange={setRange}
            points={trendPoints}
          />
        </div>
        <div className="lg:col-span-4">
          <OpdStabilityHeatmap
            applications={applications}
            statusEvents={statusEvents}
            totalOpdCount={opdCount}
          />
        </div>
        <div className="lg:col-span-3">
          <SlaRadialGaugeCard telemetry={telemetry} />
        </div>
      </div>

      {/* Row 3: Flat Operational Table */}
      <StatusEventTable limit={6} />
    </>
  );
}
