"use client";

import { useState, useMemo, useEffect } from "react";
import { Search, AlertOctagon, Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { cn } from "@/shared/lib/utils";
import { formatWibDateTime } from "@/shared/lib/date";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { fetchDisruptionsReport } from "./api";
import type { DisruptionReportResponse } from "./types";

const CAUSE_COLORS = ["#ef4444", "#f59e0b", "#2563EB", "#8b5cf6", "#10b981", "#64748b"];

export function DisruptionReportView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [report, setReport] = useState<DisruptionReportResponse | null>(null);

  useEffect(() => {
    setIsLoading(true);
    fetchDisruptionsReport({ months: 6 })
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle xl:col-span-2">
          <h3 className="mb-1 text-sm font-semibold text-ink">
            Klasifikasi Penyebab Status Non-Aktif
          </h3>
          <p className="mb-4 text-xs text-ink-muted">
            Distribusi catatan aktual 6 bulan terakhir dari database
          </p>

          {isLoading ? (
            <div className="flex h-48 items-center justify-center text-brand">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <>
              {topCauses.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  Belum ada catatan penyebab status Non-Aktif pada periode ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {topCauses.map((cause, idx) => {
                    const pct = totalEvents > 0 ? Math.round((cause.count / totalEvents) * 100) : 0;
                    return (
                      <div key={cause.cause}>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span
                            className="truncate text-xs font-medium text-ink"
                            title={cause.cause}
                          >
                            {cause.cause}
                          </span>
                          <span className="shrink-0 font-mono text-xs font-bold text-ink-secondary tabular-nums">
                            {cause.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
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

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-hairline pt-4">
                <div className="text-center">
                  <div className="text-xl font-bold text-ink tabular-nums">{totalEvents}</div>
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                    Total Catatan
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-status-offline tabular-nums">
                    {report?.summary.currentlyInactive ?? 0}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                    Masih Non-Aktif
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-bold text-status-online tabular-nums">
                    {report?.summary.recoveryRatePercent ?? 100}%
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                    Tingkat Pulih
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle xl:col-span-3">
          <h3 className="mb-1 text-sm font-semibold text-ink">Tren Status Non-Aktif Per Bulan</h3>
          <p className="mb-4 text-xs text-ink-muted">
            Jumlah kejadian Non-Aktif dan pemulihan (Aktif) 6 bulan terakhir
          </p>
          <div className="h-56">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-brand">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : trendData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                Belum ada kejadian status Non-Aktif pada 6 bulan terakhir.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} barSize={24}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(148 163 184 / 0.2)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#8C92A4" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#8C92A4" }} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="rounded-2xl border border-subtle bg-surface px-3.5 py-2.5 text-xs shadow-xl">
                          <p className="mb-1 font-bold text-ink">{label}</p>
                          <p className="text-ink-secondary">
                            Total Tercatat: <span className="font-mono font-bold text-ink">{d.total}</span>
                          </p>
                          <p className="text-ink-secondary">
                            Kembali Aktif:{" "}
                            <span className="font-mono font-bold text-status-online">{d.pulih}</span>
                          </p>
                          <p className="text-ink-secondary">
                            Masih Non-Aktif:{" "}
                            <span className="font-mono font-bold text-status-offline">
                              {d.nonAktif}
                            </span>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="total" name="Total Non-Aktif" fill="#DC2626" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline p-4 sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-ink">Rekap Historis Status Non-Aktif</h3>
            <p className="text-xs text-ink-muted">
              Riwayat aktual layanan Non-Aktif dan status pemulihannya
            </p>
          </div>
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              placeholder="Cari aplikasi, OPD, penyebab..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-brand">
            <Loader2 className="h-5 w-5 animate-spin" /> Mengumpulkan riwayat status Non-Aktif...
          </div>
        ) : filteredEvents.length === 0 ? (
          <EmptyState
            className="m-5"
            title="Tidak ada catatan status Non-Aktif ditemukan"
            icon={AlertOctagon}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-surface-muted/60">
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Aplikasi / Kode
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    OPD
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Waktu Mulai
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Waktu Pulih
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Durasi
                  </th>
                  <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    Penyebab
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredEvents.map((item) => {
                  const isActive = item.serviceStatus === "ACTIVE";
                  return (
                    <tr key={item.id} className="transition-colors hover:bg-surface-muted/50">
                      <td className="px-4 py-3">
                        <p className="line-clamp-1 font-semibold text-ink">{item.appName}</p>
                        <p className="font-mono text-[10px] text-ink-muted">{item.ticketNumber}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-secondary">
                        {item.opdName.replace(/Dinas |Badan /, "")}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                            isActive
                              ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D] dark:border-[#065F46]/50 dark:bg-[#0F261F] dark:text-[#6EE7B7]"
                              : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D]/50 dark:bg-[#2A1418] dark:text-[#FCA5A5]"
                          )}
                        >
                          {isActive ? "Aktif (Pulih)" : "Non-Aktif"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-ink-secondary">
                        {item.createdAt ? formatWibDateTime(item.createdAt) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-ink-secondary">
                        {item.resolvedAt ? formatWibDateTime(item.resolvedAt) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-ink-secondary">
                        {item.duration}
                      </td>
                      <td className="line-clamp-2 max-w-[240px] px-4 py-3 text-ink-secondary">
                        {item.cause}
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
