"use client";

import { useState, useMemo, useEffect } from "react";
import { Search, AlertOctagon, Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/api-client";

interface DisruptionEventRow {
  id: string;
  ticketNumber: string;
  appName: string;
  opdCode: string;
  opdName: string;
  serviceStatus: "ACTIVE" | "INACTIVE";
  severity: string;
  cause: string;
  duration: string;
  createdAt: string;
  resolvedAt: string | null;
}

interface DisruptionReportResponse {
  months: number;
  generatedAt: string;
  summary: {
    totalEvents: number;
    currentlyInactive: number;
    recoveredCount: number;
    recoveryRatePercent: number;
  };
  monthlyTrend: Array<{ key: string; month: string; total: number; nonAktif: number; pulih: number }>;
  topCauses: Array<{ cause: string; count: number }>;
  events: DisruptionEventRow[];
}

const CAUSE_COLORS = ["#ef4444", "#f59e0b", "#3b82f6", "#8b5cf6", "#10b981", "#64748b"];

export function DisruptionReportView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [report, setReport] = useState<DisruptionReportResponse | null>(null);

  useEffect(() => {
    setIsLoading(true);
    apiFetch<DisruptionReportResponse>("/api/reports/disruptions?months=6")
      .then((data) => setReport(data))
      .catch((err) => console.error("Gagal memuat laporan status Non-Aktif:", err))
      .finally(() => setIsLoading(false));
  }, []);

  const events = useMemo(() => report?.events || [], [report]);
  const trendData = report?.monthlyTrend || [];
  const topCauses = report?.topCauses || [];
  const totalEvents = report?.summary.totalEvents ?? 0;

  const filteredEvents = useMemo(() => {
    if (!searchQuery.trim()) return events;
    const q = searchQuery.toLowerCase();
    return events.filter(
      (r) =>
        r.appName.toLowerCase().includes(q) ||
        r.opdName.toLowerCase().includes(q) ||
        r.cause.toLowerCase().includes(q) ||
        r.ticketNumber.toLowerCase().includes(q)
    );
  }, [searchQuery, events]);

  const fmtTime = (iso: string | null) => {
    if (!iso) return "—";
    return (
      new Date(iso).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }) + " WIB"
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        {/* Cause Breakdown */}
        <div className="xl:col-span-2 rounded-xl border border-border bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-ink mb-1">Klasifikasi Penyebab Status Non-Aktif</h3>
          <p className="text-xs text-ink/45 mb-4">Distribusi catatan aktual 6 bulan terakhir dari database</p>

          {isLoading ? (
            <div className="flex justify-center items-center h-48 text-brand">
              <Loader2 className="animate-spin w-6 h-6" />
            </div>
          ) : (
            <>
              {topCauses.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink/50">
                  Belum ada catatan penyebab status Non-Aktif pada periode ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {topCauses.map((cause, idx) => {
                    const pct = totalEvents > 0 ? Math.round((cause.count / totalEvents) * 100) : 0;
                    return (
                      <div key={cause.cause}>
                        <div className="flex items-center justify-between mb-1 gap-2">
                          <span className="text-xs font-medium text-ink truncate" title={cause.cause}>
                            {cause.cause}
                          </span>
                          <span className="text-xs font-mono font-bold text-ink/70 shrink-0">
                            {cause.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-2 rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: CAUSE_COLORS[idx % CAUSE_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-border grid grid-cols-3 gap-2">
                <div className="text-center">
                  <div className="text-xl font-bold text-ink">{totalEvents}</div>
                  <div className="text-[10px] text-ink/50 uppercase tracking-wider">Total Catatan</div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-status-offline">
                    {report?.summary.currentlyInactive ?? 0}
                  </div>
                  <div className="text-[10px] text-ink/50 uppercase tracking-wider">Masih Non-Aktif</div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-status-online">
                    {report?.summary.recoveryRatePercent ?? 100}%
                  </div>
                  <div className="text-[10px] text-ink/50 uppercase tracking-wider">Tingkat Pulih</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Monthly Trend Chart */}
        <div className="xl:col-span-3 rounded-xl border border-border bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-ink mb-1">Tren Status Non-Aktif Per Bulan</h3>
          <p className="text-xs text-ink/45 mb-4">Jumlah kejadian Non-Aktif dan pemulihan (Aktif) 6 bulan terakhir</p>
          <div className="h-56">
            {isLoading ? (
              <div className="flex justify-center items-center h-full text-brand">
                <Loader2 className="animate-spin w-6 h-6" />
              </div>
            ) : trendData.length === 0 ? (
              <div className="flex justify-center items-center h-full text-xs text-ink/45">
                Belum ada kejadian status Non-Aktif pada 6 bulan terakhir.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} barSize={22}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-border bg-white px-3 py-2 shadow-lg text-xs">
                          <p className="font-bold text-ink mb-1">{label}</p>
                          <p className="text-ink/70">
                            Total Tercatat: <span className="font-bold text-ink">{d.total}</span>
                          </p>
                          <p className="text-ink/70">
                            Kembali Aktif: <span className="font-bold text-status-online">{d.pulih}</span>
                          </p>
                          <p className="text-ink/70">
                            Masih Non-Aktif: <span className="font-bold text-status-offline">{d.nonAktif}</span>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="total" name="Total Non-Aktif" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-ink">Rekap Historis Status Non-Aktif</h3>
            <p className="text-xs text-ink/45">Riwayat aktual layanan Non-Aktif dan status pemulihannya</p>
          </div>
          <div className="relative min-w-[200px]">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink/40" />
            <input
              type="text"
              placeholder="Cari aplikasi, OPD, penyebab..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-border bg-canvas/40 py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink/40 focus:border-brand focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-10 text-brand gap-2 text-xs">
            <Loader2 className="animate-spin w-5 h-5" /> Mengumpulkan riwayat status Non-Aktif...
          </div>
        ) : filteredEvents.length === 0 ? (
          <EmptyState className="m-4" title="Tidak ada catatan status Non-Aktif ditemukan" icon={AlertOctagon} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[800px]">
              <thead>
                <tr className="border-b border-border bg-canvas/60">
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Aplikasi / Kode</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">OPD</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Status</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Waktu Mulai</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Waktu Pulih</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Durasi</th>
                  <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Penyebab</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredEvents.map((item) => {
                  const isActive = item.serviceStatus === "ACTIVE";
                  return (
                    <tr key={item.id} className="hover:bg-canvas/40 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink line-clamp-1">{item.appName}</p>
                        <p className="font-mono text-[10px] text-ink/45">{item.ticketNumber}</p>
                      </td>
                      <td className="px-4 py-3 text-ink/65 whitespace-nowrap">
                        {item.opdName.replace(/Dinas |Badan /, "")}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            isActive
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-red-100 text-red-700 border-red-200"
                          )}
                        >
                          {isActive ? "Aktif (Pulih)" : "Non-Aktif"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink/60 whitespace-nowrap">
                        {fmtTime(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink/60 whitespace-nowrap">
                        {fmtTime(item.resolvedAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink/70 whitespace-nowrap">{item.duration}</td>
                      <td className="px-4 py-3 text-ink/65 max-w-[240px] line-clamp-2">{item.cause}</td>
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
