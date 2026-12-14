"use client";

import { useEffect, useMemo, useState } from "react";

import { cn } from "@/shared/lib/utils";
import type { StatusMetric } from "@/shared/types/common";
import { fetchStatusTrend } from "./api";
import type { TrendPoint } from "./types";

type RangeOption = "7d" | "30d";

interface StatusTrendChartProps {
  title?: string;
  appMetrics?: StatusMetric[];
}

function buildPolylinePath(values: number[], maxVal: number): string {
  if (values.length === 0) return "";
  const safeMax = Math.max(maxVal, 1);
  if (values.length === 1) {
    const y = 140 - (values[0] / safeMax) * 120;
    return `M 0 ${y} L 500 ${y}`;
  }
  const coords = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * 500;
    const y = 140 - (v / safeMax) * 120;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `M ${coords.join(" L ")}`;
}

export function StatusTrendChart({
  title = "Grafik Status Aplikasi",
  appMetrics = [],
}: StatusTrendChartProps) {
  const [range, setRange] = useState<RangeOption>("7d");
  const [points, setPoints] = useState<TrendPoint[]>([]);

  useEffect(() => {
    let active = true;
    const days: 7 | 30 = range === "30d" ? 30 : 7;
    fetchStatusTrend(days)
      .then((pts) => {
        if (active) setPoints(pts);
      })
      .catch(() => {
        if (active) setPoints([]);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const fallbackPoint = useMemo<TrendPoint>(() => {
    const online = Number(appMetrics.find((m) => m.key === "online")?.value || 0);
    const warning = Number(appMetrics.find((m) => m.key === "warning")?.value || 0);
    const offline = Number(appMetrics.find((m) => m.key === "offline")?.value || 0);
    const today = new Date().toISOString().slice(0, 10);
    return { date: today, label: today.slice(5), online, warning, offline };
  }, [appMetrics]);

  const effectivePoints = useMemo(
    () => (points.length > 0 ? points : [fallbackPoint]),
    [points, fallbackPoint]
  );

  const { onlinePath, warningPath, offlinePath, labels } = useMemo(() => {
    const maxTotal = Math.max(
      1,
      ...effectivePoints.map((p) => p.online + p.warning + p.offline)
    );
    return {
      onlinePath: buildPolylinePath(
        effectivePoints.map((p) => p.online),
        maxTotal
      ),
      warningPath: buildPolylinePath(
        effectivePoints.map((p) => p.warning),
        maxTotal
      ),
      offlinePath: buildPolylinePath(
        effectivePoints.map((p) => p.offline),
        maxTotal
      ),
      labels: effectivePoints.map((p) => p.label),
    };
  }, [effectivePoints]);

  return (
    <div className="flex flex-col justify-between h-full bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-[11px] text-slate-400">
            {range === "7d" ? "Tren Aktual 7 Hari Terakhir" : "Tren Aktual 30 Hari Terakhir"} (
            {effectivePoints.length} titik data)
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold">
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-0.5 bg-emerald-500 rounded-full" /> Aktif
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-0.5 bg-amber-500 rounded-full" /> Peringatan
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-0.5 bg-red-500 rounded-full" /> Non-Aktif
            </span>
          </div>

          <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setRange("7d")}
              className={cn(
                "px-2.5 py-1 text-xs font-semibold rounded-md transition-all",
                range === "7d"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              7 Hari
            </button>
            <button
              type="button"
              onClick={() => setRange("30d")}
              className={cn(
                "px-2.5 py-1 text-xs font-semibold rounded-md transition-all",
                range === "30d"
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              30 Hari
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex-1 min-h-[200px] flex flex-col justify-between pt-2">
        <div className="absolute inset-x-0 top-3 bottom-6 flex items-center justify-center">
          <svg
            className="w-full h-full overflow-visible"
            viewBox="0 0 500 150"
            preserveAspectRatio="none"
          >
            <line x1="0" y1="0" x2="500" y2="0" stroke="#f1f5f9" strokeDasharray="4 4" />
            <line x1="0" y1="50" x2="500" y2="50" stroke="#f1f5f9" strokeDasharray="4 4" />
            <line x1="0" y1="100" x2="500" y2="100" stroke="#f1f5f9" strokeDasharray="4 4" />
            <line x1="0" y1="150" x2="500" y2="150" stroke="#f1f5f9" strokeDasharray="4 4" />

            <path d={onlinePath} fill="none" stroke="#10b981" strokeWidth="2.5" />
            <path d={warningPath} fill="none" stroke="#f59e0b" strokeWidth="2" />
            <path d={offlinePath} fill="none" stroke="#ef4444" strokeWidth="2" />
          </svg>
        </div>

        <div className="flex justify-between items-end text-[10px] text-slate-400 font-medium font-mono pt-4 z-10 border-t border-slate-100 mt-auto">
          {labels.slice(0, 7).map((lbl, idx) => (
            <span key={`${lbl}-${idx}`}>{lbl}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
