"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import type { DashboardTelemetrySummary } from "./dashboard-telemetry";
import { computeRadialGaugeTicks } from "./dashboard-chart-utils";

interface SlaRadialGaugeCardProps {
  telemetry: DashboardTelemetrySummary;
}

const COBALT_RAMP = ["#1D4ED8", "#2563EB", "#3B82F6", "#60A5FA", "#93C5FD"];

function pickCobaltTickColor(step: number): string {
  const idx = Math.min(COBALT_RAMP.length - 1, Math.floor(step * COBALT_RAMP.length));
  return COBALT_RAMP[idx];
}

export function SlaRadialGaugeCard({ telemetry }: SlaRadialGaugeCardProps) {
  const ticks = useMemo(
    () => computeRadialGaugeTicks(telemetry.uptimePct, 19),
    [telemetry.uptimePct]
  );

  const cx = 130;
  const cy = 114;
  const radius = 84;

  return (
    <section className="flex h-full flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold tracking-tight text-ink">
          Indeks Kesehatan SLA
        </h3>
        <Link
          href="/response-time"
          aria-label="Lihat detail response time"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-muted text-ink-secondary transition-colors hover:text-ink"
        >
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* 19-Tick Semi-Circle Radial Pill Gauge (CodeXr v21 Signature) */}
      <div className="relative mx-auto my-1 flex w-full max-w-[260px] flex-col items-center">
        <svg viewBox="0 0 260 132" className="h-[132px] w-full overflow-visible" aria-hidden="true">
          {ticks.map((tick) => {
            const rad = (tick.angleDeg * Math.PI) / 180;
            const x = cx + radius * Math.cos(rad);
            const y = cy + radius * Math.sin(rad);
            const rot = tick.angleDeg;
            return (
              <rect
                key={tick.index}
                x={x - 10}
                y={y - 3.5}
                width={20}
                height={7}
                rx={3.5}
                transform={`rotate(${rot} ${x} ${y})`}
                fill={tick.active ? pickCobaltTickColor(tick.colorStep) : "rgb(var(--border-subtle))"}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute bottom-1 flex flex-col items-center text-center">
          <span className="text-[28px] font-bold leading-none tracking-[-0.03em] text-ink tabular-nums">
            {telemetry.uptimePct.toFixed(1)}%
          </span>
          <span className="mt-1 text-[11px] text-ink-muted">dari target SLA 99.5%</span>
        </div>
      </div>

      {/* Fastest / Slowest Active Services (CodeXr Relay Signature) */}
      <div className="space-y-2 rounded-2xl bg-surface-muted px-3.5 py-2.5 text-xs dark:border dark:border-hairline">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-ink-muted">
            Tercepat ·{" "}
            <strong className="font-semibold text-ink">
              {telemetry.fastestApp?.name || "—"}
            </strong>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-status-online tabular-nums">
            {telemetry.fastestApp ? `${telemetry.fastestApp.latencyMs} ms` : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-ink-muted">
            Terlambat ·{" "}
            <strong className="font-semibold text-ink">
              {telemetry.slowestApp?.name || "—"}
            </strong>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-status-warning tabular-nums">
            {telemetry.slowestApp
              ? `${telemetry.slowestApp.latencyMs.toLocaleString("id-ID")} ms`
              : "—"}
          </span>
        </div>
      </div>
    </section>
  );
}
