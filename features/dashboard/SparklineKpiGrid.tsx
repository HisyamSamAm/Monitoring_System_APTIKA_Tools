"use client";

import { useId } from "react";
import { cn } from "@/shared/lib/utils";
import {
  buildSmoothSparklinePaths,
  type DashboardTelemetrySummary,
} from "./dashboard-telemetry";

interface SparklineKpiGridProps {
  telemetry: DashboardTelemetrySummary;
}

function WaveSparkline({
  values,
  stroke,
  fillTop,
}: {
  values: number[];
  stroke: string;
  fillTop: string;
}) {
  const gradId = useId();
  const { linePath, areaPath } = buildSmoothSparklinePaths(values, 320, 56);

  return (
    <svg
      viewBox="0 0 320 56"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillTop} stopOpacity="0.28" />
          <stop offset="100%" stopColor={fillTop} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function SparklineKpiGrid({ telemetry }: SparklineKpiGridProps) {
  const deltaSign =
    telemetry.trendDeltaPct != null && telemetry.trendDeltaPct >= 0 ? "+" : "";
  const deltaText =
    telemetry.trendDeltaPct != null
      ? `${deltaSign}${telemetry.trendDeltaPct.toFixed(1)}%`
      : `${telemetry.online} aktif`;

  const p95Label =
    telemetry.p95LatencyMs >= 1000
      ? `P95 ${(telemetry.p95LatencyMs / 1000).toFixed(2)}s`
      : `P95 ${telemetry.p95LatencyMs} ms`;

  return (
    <section
      aria-label="Ringkasan Metrik Utama"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* Card 1: Obsidian Cobalt-Glow Focal Spotlight (Max 1 per screen) */}
      <article className="relative h-[156px] overflow-hidden rounded-card bg-focal p-5 text-white shadow-soft-lg dark:border dark:border-brand/35 dark:shadow-soft-dark">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(37,99,235,0.58) 0%, rgba(37,99,235,0.16) 55%, rgba(37,99,235,0) 75%)",
          }}
        />
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <h2 className="truncate text-[13px] font-semibold text-zinc-200">
              Kesehatan Global
            </h2>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
            ↗ {deltaText}
          </span>
        </div>

        <div className="relative z-10 mt-3 flex items-baseline gap-2.5">
          <p className="text-[32px] font-bold leading-none tracking-[-0.03em] text-white tabular-nums">
            {telemetry.uptimePct.toFixed(2)}%
          </p>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            {telemetry.online}/{telemetry.total} aktif
          </span>
        </div>

        <WaveSparkline
          values={telemetry.sparklines.uptime}
          stroke="#93C5FD"
          fillTop="#60A5FA"
        />
      </article>

      {/* Card 2: Layanan Non-Aktif (Neutral Surface) */}
      <article className="relative h-[156px] overflow-hidden rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-[#2A1418]">
              <span className="h-2 w-2 rounded-full bg-status-offline" />
            </span>
            <h2 className="truncate text-[13px] font-semibold text-ink-secondary">
              Layanan Non-Aktif
            </h2>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-red-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-red-700 dark:bg-[#2A1418] dark:text-red-300">
            {telemetry.offlinePct.toFixed(1)}%
          </span>
        </div>

        <div className="relative z-10 mt-3 flex items-baseline gap-2.5">
          <p
            className={cn(
              "text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums",
              telemetry.offline > 0 ? "text-status-offline" : "text-ink"
            )}
          >
            {telemetry.offline}
          </p>
          <span className="truncate text-xs text-ink-muted">
            {telemetry.warning > 0
              ? `${telemetry.warning} peringatan · ${telemetry.maintenance} maint`
              : "perlu tindak lanjut"}
          </span>
        </div>

        <WaveSparkline
          values={telemetry.sparklines.offline}
          stroke="#EF4444"
          fillTop="#EF4444"
        />
      </article>

      {/* Card 3: Rata-rata Latensi (Neutral Surface) */}
      <article className="relative h-[156px] overflow-hidden rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft">
              <span className="h-2 w-2 rounded-full bg-brand" />
            </span>
            <h2 className="truncate text-[13px] font-semibold text-ink-secondary">
              Rata-rata Latensi
            </h2>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-brand dark:text-blue-300">
            {p95Label}
          </span>
        </div>

        <div className="relative z-10 mt-3 flex items-baseline gap-2">
          <p className="text-[32px] font-bold leading-none tracking-[-0.03em] text-ink tabular-nums">
            {telemetry.avgLatencyMs}
            <span className="ml-1 font-mono text-base font-medium text-ink-muted">ms</span>
          </p>
          {telemetry.slowCount > 0 && (
            <span className="truncate text-xs font-semibold text-status-warning">
              {telemetry.slowCount} lambat
            </span>
          )}
        </div>

        <WaveSparkline
          values={telemetry.sparklines.latency}
          stroke="#2563EB"
          fillTop="#3B82F6"
        />
      </article>

      {/* Card 4: Kepatuhan SLA & SSL (Neutral Surface) */}
      <article className="relative h-[156px] overflow-hidden rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 dark:bg-[#0F261F]">
              <span className="h-2 w-2 rounded-full bg-status-online" />
            </span>
            <h2 className="truncate text-[13px] font-semibold text-ink-secondary">
              Kepatuhan SLA & SSL
            </h2>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:bg-[#0F261F] dark:text-emerald-300">
            Target 99.5%
          </span>
        </div>

        <div className="relative z-10 mt-3 flex items-baseline gap-2.5">
          <p className="text-[32px] font-bold leading-none tracking-[-0.03em] text-ink tabular-nums">
            {telemetry.slaCompliancePct.toFixed(1)}%
          </p>
          <span className="truncate text-xs text-ink-muted">
            {telemetry.sslExpiringCount > 0
              ? `${telemetry.sslExpiringCount} SSL < 30h`
              : "SSL aman"}
          </span>
        </div>

        <WaveSparkline
          values={telemetry.sparklines.sla}
          stroke="#16A34A"
          fillTop="#22C55E"
        />
      </article>
    </section>
  );
}
