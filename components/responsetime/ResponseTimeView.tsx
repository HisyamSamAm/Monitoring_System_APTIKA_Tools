"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { Search, Activity, TrendingUp, TrendingDown, Loader2 } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/api-client";

const RANGE_LABELS: Record<string, string> = {
  "24h": "24 Jam Terakhir",
  "7d": "7 Hari Terakhir",
  "30d": "30 Hari Terakhir",
};

const STATUS_CFG = {
  normal: { label: "Normal", class: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  high: { label: "Lambat", class: "bg-amber-100 text-amber-800 border-amber-200" },
  critical: { label: "Non-Aktif", class: "bg-red-100 text-red-700 border-red-200" },
};

const CHART_COLORS = ["#10b981", "#ef4444", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];

interface ResponseTimeAppRow {
  id: number;
  name: string;
  url: string;
  opdCode: string;
  opdName: string;
  serviceStatus: string;
  avgMs: number | null;
  maxMs: number | null;
  p95Ms: number | null;
  currentLatencyMs: number | null;
  series: Array<{ label: string; avgMs: number | null; maxMs: number | null; p95Ms: number | null }>;
}

interface ResponseTimeReportResponse {
  range: string;
  generatedAt: string;
  summary: { avgMs: number | null; maxMs: number | null; p95Ms: number | null; measuredApps: number };
  departments: Array<{ code: string; name: string }>;
  timeline: Array<{ label: string; avgMs: number | null; maxMs: number | null; p95Ms: number | null }>;
  apps: ResponseTimeAppRow[];
}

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
      const params = new URLSearchParams({ range });
      if (opdFilter !== "all") params.set("opd", opdFilter);
      const data = await apiFetch<ResponseTimeReportResponse>(`/api/reports/response-time?${params.toString()}`);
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
      (a) => a.appName.toLowerCase().includes(q) || a.opdName.toLowerCase().includes(q) || a.opdCode.toLowerCase().includes(q)
    );
  }, [allAppsData, searchQuery]);

  const selectedApps = useMemo(
    () => allAppsData.filter((a) => selectedAppIds.has(a.appId)),
    [allAppsData, selectedAppIds]
  );

  const chartData = useMemo(() => {
    const labelSet = new Set<string>();
    selectedApps.forEach((app) => app.series.forEach((p) => labelSet.add(p.label)));
    const labels = [...labelSet].sort();

    if (labels.length === 0 && (report?.timeline?.length || 0) > 0) {
      return report!.timeline.map((pt) => ({ timestamp: pt.label, globalAvg: pt.avgMs }));
    }

    return labels.map((label) => {
      const point: Record<string, any> = { timestamp: label };
      selectedApps.forEach((app) => {
        const match = app.series.find((s) => s.label === label);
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
      <div className="rounded-lg border border-border bg-white px-3 py-2 shadow-lg text-xs">
        <p className="font-bold text-ink mb-1.5">{label}</p>
        {payload.map((p) => (
          <div key={p.name} className="flex items-center gap-2 py-0.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="text-ink/70 max-w-[150px] truncate">{p.name}</span>
            <span className="font-mono font-bold text-ink ml-auto">{p.value}ms</span>
          </div>
        ))}
      </div>
    );
  };

  const fmtMs = (v: number | null | undefined) => (v == null ? "—" : `${v}ms`);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Tren Waktu Respons Aplikasi</h2>
            <p className="text-xs text-ink/45">
              {RANGE_LABELS[range]} — Data latensi aktual PostgreSQL ({report?.summary.measuredApps ?? 0} layanan terukur)
            </p>
          </div>
          <div className="sm:ml-auto flex items-center gap-1 rounded-lg border border-border bg-canvas p-0.5">
            {(["24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded-md transition-colors",
                  range === r ? "bg-white text-brand shadow-sm" : "text-ink/50 hover:text-ink"
                )}
              >
                {r === "24h" ? "24 Jam" : r === "7d" ? "7 Hari" : "30 Hari"}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="h-64 flex items-center justify-center text-ink/45 text-xs gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-brand" /> Memuat grafik waktu respons...
          </div>
        ) : chartData.length > 0 && selectedApps.length > 0 ? (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <YAxis unit="ms" tick={{ fontSize: 10, fill: "#94a3b8" }} width={55} />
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
          <div className="h-44 flex items-center justify-center text-ink/45 text-xs text-center px-4">
            Belum ada deret waktu respons untuk periode {RANGE_LABELS[range]}. Data akan tampil otomatis setelah worker selesai mencatat sampel pengecekan.
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4 border-b border-border">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink/40" />
            <input
              type="text"
              placeholder="Cari aplikasi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-border bg-canvas/40 py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink/40 focus:border-brand focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={opdFilter}
            onChange={(e) => setOpdFilter(e.target.value)}
            className="rounded-lg border border-border bg-canvas/40 py-1.5 px-3 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer max-w-[240px]"
          >
            <option value="all">Semua OPD ({departments.length})</option>
            {departments.map((opd) => (
              <option key={opd.code} value={opd.code}>
                {opd.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-ink/50 ml-auto">Pilih maks. 5 aplikasi untuk dibandingkan di grafik</p>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-ink/50">
            <Loader2 className="h-6 w-6 animate-spin text-brand" />
            <span className="text-xs font-medium">Memuat data latensi aplikasi...</span>
          </div>
        ) : filteredSummaries.length === 0 ? (
          <EmptyState className="m-4" title="Tidak ada data ditemukan" icon={Activity} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[650px]">
              <thead>
                <tr className="border-b border-border bg-canvas/60">
                  <th className="px-4 py-3 w-8"></th>
                  {["Aplikasi", "OPD", "Latensi Terakhir", "Rata-rata", "Maks", "P95", "Status"].map((h) => (
                    <th key={h} className="px-3 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredSummaries.map((app) => {
                  const isSelected = selectedAppIds.has(app.appId);
                  const statusCfg = STATUS_CFG[app.status as keyof typeof STATUS_CFG] || STATUS_CFG.normal;
                  return (
                    <tr
                      key={app.appId}
                      className={cn(
                        "hover:bg-canvas/40 transition-colors cursor-pointer",
                        isSelected ? "bg-brand-soft/30" : ""
                      )}
                      onClick={() => toggleApp(app.appId)}
                    >
                      <td className="px-4 py-3">
                        <div
                          className={cn(
                            "h-3.5 w-3.5 rounded border-2 transition-colors",
                            isSelected ? "border-brand bg-brand" : "border-slate-300"
                          )}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-ink line-clamp-1">{app.appName}</p>
                      </td>
                      <td className="px-3 py-3 text-ink/60 uppercase">{app.opdCode}</td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "font-mono font-bold text-sm",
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
                      <td className="px-3 py-3 font-mono text-ink/70">{fmtMs(app.avgLatency)}</td>
                      <td className="px-3 py-3 font-mono text-ink/70">{fmtMs(app.maxLatency)}</td>
                      <td className="px-3 py-3 font-mono text-ink/70">{fmtMs(app.p95Latency)}</td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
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
