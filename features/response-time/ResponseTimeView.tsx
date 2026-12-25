"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Loader2, Search, TrendingDown, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { cn } from "@/shared/lib/utils";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { fetchResponseTimeReport } from "./api";
import type { ResponseTimeReportResponse } from "./types";

const RANGE_LABELS: Record<string, string> = {
  "24h": "24 Jam Terakhir",
  "7d": "7 Hari Terakhir",
  "30d": "30 Hari Terakhir",
};

const STATUS_CFG = {
  normal: {
    label: "Normal",
    class:
      "bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#0F261F] dark:text-[#6EE7B7] dark:border-[#065F46]/50",
  },
  high: {
    label: "Lambat",
    class:
      "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#291E0E] dark:text-[#FCD34D] dark:border-[#92400E]/50",
  },
  critical: {
    label: "Non-Aktif",
    class:
      "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50",
  },
};

const CHART_COLORS = [
  "#2563EB",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

export function ResponseTimeView() {
  const [range, setRange] = useState<"24h" | "7d" | "30d">("7d");
  const [searchQuery, setSearchQuery] = useState("");
  const [opdFilter, setOpdFilter] = useState("all");

  const [report, setReport] = useState<ResponseTimeReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedAppIds, setSelectedAppIds] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchResponseTimeReport({ range, opd: opdFilter });
      setReport(data);

      const measuredApps = (data.apps || []).filter((a) => a.series.length > 0 || a.avgMs != null);
      setSelectedAppIds((prev) => {
        const validPrev = [...prev].filter((id) => data.apps.some((a) => String(a.id) === id));
        if (validPrev.length > 0) return new Set(validPrev);
        return new Set(measuredApps.slice(0, 3).map((a) => String(a.id)));
      });
    } catch (err) {
      console.error("Gagal memuat laporan response time:", err);
    } finally {
      setIsLoading(false);
    }
  }, [range, opdFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const allAppsData = useMemo(() => {
    return (report?.apps || []).map((app, index) => {
      const isInactive = app.serviceStatus === "INACTIVE";
      const isSlow = app.serviceStatus === "WARNING" || (app.avgMs != null && app.avgMs > 1500);
      return {
        appId: String(app.id),
        appName: app.name,
        opdCode: app.opdCode,
        opdName: app.opdName,
        status: isInactive ? "critical" : isSlow ? "high" : "normal",
        currentLatency: app.currentLatencyMs,
        avgLatency: app.avgMs,
        maxLatency: app.maxMs,
        p95Latency: app.p95Ms,
        series: app.series || [],
        chartColor: CHART_COLORS[index % CHART_COLORS.length],
      };
    });
  }, [report]);

  const filteredSummaries = useMemo(() => {
    if (!searchQuery.trim()) return allAppsData;
    const q = searchQuery.toLowerCase();
    return allAppsData.filter(
      (a) =>
        a.appName.toLowerCase().includes(q) ||
        a.opdName.toLowerCase().includes(q) ||
        a.opdCode.toLowerCase().includes(q)
    );
  }, [allAppsData, searchQuery]);

  const selectedApps = useMemo(
    () => allAppsData.filter((a) => selectedAppIds.has(a.appId)),
    [allAppsData, selectedAppIds]
  );

  const chartData = useMemo(() => {
    const bucketMap = new Map<string, string>();
    selectedApps.forEach((app) =>
      app.series.forEach((p) => {
        const key = p.bucketKey || p.label;
        if (!bucketMap.has(key)) bucketMap.set(key, p.label);
      })
    );
    const orderedBuckets = [...bucketMap.entries()].sort((a, b) => a[0].localeCompare(b[0]));

    if (orderedBuckets.length === 0 && (report?.timeline?.length || 0) > 0) {
      return report!.timeline.map((pt) => ({ timestamp: pt.label, globalAvg: pt.avgMs }));
    }

    return orderedBuckets.map(([bucketKey, label]) => {
      const point: Record<string, any> = { timestamp: label };
      selectedApps.forEach((app) => {
        const match = app.series.find((s) => (s.bucketKey || s.label) === bucketKey);
        if (match?.avgMs != null) point[app.appId] = match.avgMs;
      });
      return point;
    });
  }, [selectedApps, report]);

  const toggleApp = (appId: string) => {
    setSelectedAppIds((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) {
        if (next.size > 1) next.delete(appId);
      } else if (next.size < 5) {
        next.add(appId);
      }
      return next;
    });
  };

  const departments = report?.departments || [];

  const CustomTooltip = ({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: { name: string; value: number; color: string }[];
    label?: string;
  }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-2xl border border-subtle bg-surface px-3.5 py-2.5 text-xs shadow-xl">
        <p className="mb-1.5 font-bold text-ink">{label}</p>
        {payload.map((p) => (
          <div key={p.name} className="flex items-center gap-2 py-0.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="max-w-[150px] truncate text-ink-secondary">{p.name}</span>
            <span className="ml-auto font-mono font-bold text-ink tabular-nums">{p.value}ms</span>
          </div>
        ))}
      </div>
    );
  };

  const fmtMs = (v: number | null | undefined) => (v == null ? "—" : `${v}ms`);

  return (
    <div className="space-y-4">
      <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-ink">Tren Waktu Respons Aplikasi</h2>
            <p className="text-xs text-ink-muted">
              {RANGE_LABELS[range]} — Data latensi aktual PostgreSQL (
              {report?.summary.measuredApps ?? 0} layanan terukur)
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-hairline bg-surface-muted p-1 sm:ml-auto">
            {(["24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  range === r
                    ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {r === "24h" ? "24 Jam" : r === "7d" ? "7 Hari" : "30 Hari"}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="flex h-64 items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="h-5 w-5 animate-spin text-brand" /> Memuat grafik waktu respons...
          </div>
        ) : chartData.length > 0 && selectedApps.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(148 163 184 / 0.2)" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 10, fill: "#8C92A4" }} />
                <YAxis unit="ms" tick={{ fontSize: 10, fill: "#8C92A4" }} width={55} />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "11px" }} />
                {selectedApps.map((app) => (
                  <Line
                    key={app.appId}
                    type="monotone"
                    dataKey={app.appId}
                    name={app.appName.split(" ").slice(0, 3).join(" ")}
                    stroke={app.chartColor}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    activeDot={{ r: 4 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center px-4 text-center text-xs text-ink-muted">
            Belum ada deret waktu respons untuk periode {RANGE_LABELS[range]}. Data akan tampil
            otomatis setelah worker selesai mencatat sampel pengecekan.
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-hairline p-4 sm:px-5">
          <div className="relative min-w-[180px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              placeholder="Cari aplikasi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <select
            value={opdFilter}
            onChange={(e) => setOpdFilter(e.target.value)}
            className="max-w-[240px] cursor-pointer rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
          >
            <option value="all">Semua OPD ({departments.length})</option>
            {departments.map((opd) => (
              <option key={opd.code} value={opd.code}>
                {opd.name}
              </option>
            ))}
          </select>
          <p className="ml-auto text-xs text-ink-muted">
            Pilih maks. 5 aplikasi untuk dibandingkan di grafik
          </p>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-ink-muted">
            <Loader2 className="h-6 w-6 animate-spin text-brand" />
            <span className="text-xs font-medium">Memuat data latensi aplikasi...</span>
          </div>
        ) : filteredSummaries.length === 0 ? (
          <EmptyState className="m-4" title="Tidak ada data ditemukan" icon={Activity} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-surface-muted/60">
                  <th className="w-8 px-4 py-3" />
                  {[
                    "Aplikasi",
                    "OPD",
                    "Latensi Terakhir",
                    "Rata-rata",
                    "Maks",
                    "P95",
                    "Status",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-3 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredSummaries.map((app) => {
                  const isSelected = selectedAppIds.has(app.appId);
                  const statusCfg =
                    STATUS_CFG[app.status as keyof typeof STATUS_CFG] || STATUS_CFG.normal;
                  return (
                    <tr
                      key={app.appId}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-surface-muted/50",
                        isSelected && "bg-brand/5"
                      )}
                      onClick={() => toggleApp(app.appId)}
                    >
                      <td className="px-4 py-3">
                        <div
                          className={cn(
                            "h-3.5 w-3.5 rounded border-2 transition-colors",
                            isSelected ? "border-brand bg-brand" : "border-subtle"
                          )}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <p className="line-clamp-1 font-semibold text-ink">{app.appName}</p>
                      </td>
                      <td className="px-3 py-3 uppercase text-ink-secondary">{app.opdCode}</td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "font-mono text-sm font-bold tabular-nums",
                            app.status === "critical"
                              ? "text-status-offline"
                              : app.status === "high"
                                ? "text-status-warning"
                                : "text-status-online"
                          )}
                        >
                          {app.status === "critical" ? "Non-Aktif" : fmtMs(app.currentLatency)}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-ink-secondary tabular-nums">
                        {fmtMs(app.avgLatency)}
                      </td>
                      <td className="px-3 py-3 font-mono text-ink-secondary tabular-nums">
                        {fmtMs(app.maxLatency)}
                      </td>
                      <td className="px-3 py-3 font-mono text-ink-secondary tabular-nums">
                        {fmtMs(app.p95Latency)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                            statusCfg.class
                          )}
                        >
                          {app.status === "normal" ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : (
                            <TrendingUp className="h-3 w-3" />
                          )}
                          {statusCfg.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
