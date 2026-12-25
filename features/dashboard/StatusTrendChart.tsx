"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import type { StatusMetric } from "@/shared/types/common";
import { fetchStatusTrend } from "./api";
import { buildDiagonalTrendBars } from "./dashboard-chart-utils";
import type { TrendPoint } from "./types";

export type TrendRangeOption = "7d" | "30d";

interface StatusTrendChartProps {
  title?: string;
  appMetrics?: StatusMetric[];
  range?: TrendRangeOption;
  onRangeChange?: (range: TrendRangeOption) => void;
  points?: TrendPoint[];
}

const BAR_PALETTES = [
  "bg-[#14161D] dark:bg-[#232836]",
  "bg-[#1E3A8A]",
  "bg-[#93C5FD] dark:bg-[#3B82F6]/60",
  "bg-[#14161D] dark:bg-[#232836]",
  "bg-[#3B82F6] dark:bg-[#1D4ED8]",
  "bg-[#BFDBFE] dark:bg-[#2B3654]",
];

export function StatusTrendChart({
  title = "Ketersediaan 7 Hari Terakhir",
  appMetrics = [],
  range: controlledRange,
  onRangeChange,
  points: externalPoints,
}: StatusTrendChartProps) {
  const [internalRange, setInternalRange] = useState<TrendRangeOption>("7d");
  const [fetchedPoints, setFetchedPoints] = useState<TrendPoint[]>([]);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const range = controlledRange ?? internalRange;
  const setRange = (next: TrendRangeOption) => {
    if (onRangeChange) onRangeChange(next);
    else setInternalRange(next);
  };

  useEffect(() => {
    if (externalPoints) return;
    let active = true;
    const days: 7 | 30 = range === "30d" ? 30 : 7;
    fetchStatusTrend(days)
      .then((pts) => {
        if (active) setFetchedPoints(pts);
      })
      .catch(() => {
        if (active) setFetchedPoints([]);
      });
    return () => {
      active = false;
    };
  }, [range, externalPoints]);

  const points = externalPoints ?? fetchedPoints;

  const fallbackOnline = Number(appMetrics.find((m) => m.key === "online")?.value || 0);
  const fallbackWarning = Number(appMetrics.find((m) => m.key === "warning")?.value || 0);
  const fallbackOffline = Number(appMetrics.find((m) => m.key === "offline")?.value || 0);

  const bars = useMemo(
    () => buildDiagonalTrendBars(points, fallbackOnline, fallbackWarning, fallbackOffline),
    [points, fallbackOnline, fallbackWarning, fallbackOffline]
  );

  const avgUptime = useMemo(() => {
    if (bars.length === 0) return 0;
    return bars.reduce((acc, b) => acc + b.uptimePct, 0) / bars.length;
  }, [bars]);

  const deltaPct = useMemo(() => {
    if (bars.length < 2) return null;
    return Number((bars[bars.length - 1].uptimePct - bars[0].uptimePct).toFixed(1));
  }, [bars]);

  const activeBar = bars.find((b) => b.key === hoveredKey) ?? bars.find((b) => b.isPeak) ?? bars[0];

  const minBarVal = Math.min(...bars.map((b) => b.uptimePct), 60);
  const maxBarVal = Math.max(...bars.map((b) => b.uptimePct), 100);
  const valueSpan = Math.max(8, maxBarVal - minBarVal);

  return (
    <section className="flex h-full flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold tracking-tight text-ink">
            {range === "30d" ? "Ketersediaan 30 Hari Terakhir" : title}
          </h3>
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-full bg-surface-muted p-0.5">
              {(["7d", "30d"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setRange(opt)}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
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
              href="/reports/uptime"
              aria-label="Lihat laporan uptime lengkap"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-muted text-ink-secondary transition-colors hover:text-ink"
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-[28px] font-bold leading-none tracking-[-0.03em] text-ink tabular-nums">
                {avgUptime.toFixed(2)}%
              </span>
              {deltaPct != null && (
                <span className="text-lg font-bold tracking-tight text-brand tabular-nums dark:text-blue-400">
                  {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              {activeBar
                ? `${activeBar.label}: ${activeBar.online} aktif · ${activeBar.warning} peringatan · ${activeBar.offline} non-aktif (WIB)`
                : "Agregasi ketersediaan harian WIB"}
            </p>
          </div>

          <div className="hidden items-center gap-3 text-[11px] text-ink-muted sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#14161D] dark:bg-[#3F4559]" /> Normal
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-brand" /> Puncak SLA
            </span>
          </div>
        </div>
      </div>

      {/* Diagonal-Striped Thick Pill Bars (CodeXr v21 / v14 Signature) */}
      <div className="mt-5 flex h-[176px] items-end gap-2.5 pt-2 sm:gap-3">
        {bars.map((bar, idx) => {
          const normalized = (bar.uptimePct - minBarVal) / valueSpan;
          const heightPct = Math.round(46 + normalized * 54);
          const colorClass = bar.isPeak
            ? "bg-brand"
            : BAR_PALETTES[idx % BAR_PALETTES.length];

          return (
            <div
              key={bar.key}
              onMouseEnter={() => setHoveredKey(bar.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
            >
              <div
                style={{ height: `${heightPct}%` }}
                className={cn(
                  "relative flex w-full min-w-0 items-start justify-center overflow-hidden rounded-2xl transition-transform duration-200 group-hover:-translate-y-0.5",
                  colorClass
                )}
              >
                {/* Crisp Diagonal Translucent Stripes */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(-35deg, transparent, transparent 7px, rgba(255,255,255,0.16) 7px, rgba(255,255,255,0.16) 11px)",
                  }}
                />
                <span
                  className={cn(
                    "relative z-10 mt-2.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold shadow-sm tabular-nums whitespace-nowrap",
                    bar.isPeak
                      ? "bg-[#111318] text-white dark:bg-white dark:text-[#0A0B0E]"
                      : "bg-white text-[#111318] dark:bg-[#0E1015] dark:text-zinc-100"
                  )}
                >
                  {bar.uptimePct.toFixed(1)}%
                </span>
              </div>
              <span
                className={cn(
                  "text-[11px] truncate",
                  bar.isPeak ? "font-bold text-ink" : "font-medium text-ink-muted"
                )}
              >
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
