"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, ChevronRight } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { aggregateOpdSummaries } from "./opd-utils";

export function DashboardOpdSummary() {
  const { applications } = useMonitoringData();
  const allOpds = useMemo(() => aggregateOpdSummaries(applications), [applications]);
  const opds = allOpds.slice(0, 5);

  if (allOpds.length === 0) {
    return <div className="text-sm text-ink-muted">Memuat data OPD...</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-ink">Ringkasan per Perangkat Daerah</h2>
        <Link
          href="/opd"
          className="flex items-center gap-0.5 text-xs font-semibold text-brand hover:underline"
        >
          Lihat Semua PD <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {opds.map((opd) => (
          <Link
            key={opd.code}
            href={`/opd/${encodeURIComponent(opd.code)}`}
            className="flex flex-col justify-between rounded-card bg-surface p-4 text-left shadow-soft transition-all hover:ring-1 hover:ring-brand/40 dark:border dark:border-subtle"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-xs font-bold leading-snug text-ink" title={opd.name}>
                    {opd.name}
                  </h3>
                  <p className="text-[10px] font-medium text-ink-muted">{opd.totalApps} App</p>
                </div>
              </div>

              <div className="mt-3 space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Online</span>
                  <span className="font-mono font-bold text-status-online tabular-nums">
                    {opd.onlineApps}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Warning</span>
                  <span className="font-mono font-bold text-status-warning tabular-nums">
                    {opd.warningApps}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Offline</span>
                  <span className="font-mono font-bold text-status-offline tabular-nums">
                    {opd.offlineApps}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 w-full space-y-1 border-t border-hairline pt-2.5 text-[11px]">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Latency</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {opd.avgLatencyMs == null ? "—" : `${opd.avgLatencyMs} ms`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Uptime</span>
                <span
                  className={cn(
                    "font-mono font-bold tabular-nums",
                    opd.healthStatus === "critical"
                      ? "text-status-offline"
                      : opd.healthStatus === "warning"
                        ? "text-status-warning"
                        : "text-status-online"
                  )}
                >
                  {opd.avgUptime == null ? "Belum Diukur" : `${opd.avgUptime.toFixed(2)}%`}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function OpdSummaryGrid() {
  const { applications } = useMonitoringData();
  const opds = useMemo(() => aggregateOpdSummaries(applications), [applications]);
  const [healthFilter, setHealthFilter] = useState<string>("all");

  const filtered = opds.filter((opd) => {
    if (healthFilter === "healthy") return opd.healthStatus === "healthy";
    if (healthFilter === "warning") return opd.healthStatus === "warning";
    if (healthFilter === "critical") return opd.healthStatus === "critical";
    return true;
  });

  if (opds.length === 0) {
    return <div className="text-sm text-ink-muted">Memuat data OPD...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-hairline bg-surface p-1 shadow-soft dark:border-subtle">
          {[
            { k: "all", l: "Semua OPD" },
            { k: "healthy", l: "Sehat" },
            { k: "warning", l: "Perhatian" },
            { k: "critical", l: "Kritis" },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setHealthFilter(tab.k)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                healthFilter === tab.k
                  ? "bg-brand text-white shadow-sm"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              {tab.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((opd) => (
          <div
            key={opd.code}
            className="flex flex-col justify-between rounded-card bg-surface p-4 shadow-soft transition-all hover:ring-1 hover:ring-brand/40 dark:border dark:border-subtle"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-brand/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-brand">
                  {opd.code.toUpperCase()}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                    opd.healthStatus === "critical"
                      ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] dark:border-[#7F1D1D]/50 dark:bg-[#2A1418] dark:text-[#FCA5A5]"
                      : opd.healthStatus === "warning"
                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-[#92400E]/50 dark:bg-[#291E0E] dark:text-[#FCD34D]"
                        : "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D] dark:border-[#065F46]/50 dark:bg-[#0F261F] dark:text-[#6EE7B7]"
                  )}
                >
                  {opd.healthStatus === "critical"
                    ? "Kritis"
                    : opd.healthStatus === "warning"
                      ? "Perhatian"
                      : "Sehat"}
                </span>
              </div>

              <h3 className="mt-2.5 line-clamp-1 text-xs font-bold text-ink" title={opd.name}>
                {opd.name}
              </h3>
              <p className="text-[11px] text-ink-muted">
                {opd.offlineApps > 0 || opd.warningApps > 0
                  ? `${opd.offlineApps + opd.warningApps} Layanan Non-Aktif / Peringatan`
                  : "Semua Layanan Aktif"}
              </p>

              <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl border border-hairline bg-surface-muted/70 p-2.5 text-center">
                <div>
                  <p className="text-[9px] font-semibold uppercase text-ink-muted">Total</p>
                  <p className="font-mono text-xs font-bold text-ink tabular-nums">
                    {opd.totalApps}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase text-status-online">Online</p>
                  <p className="font-mono text-xs font-bold text-status-online tabular-nums">
                    {opd.onlineApps}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase text-status-offline">Kendala</p>
                  <p className="font-mono text-xs font-bold text-status-offline tabular-nums">
                    {opd.warningApps + opd.offlineApps}
                  </p>
                </div>
              </div>
            </div>

            <Link
              href={`/opd/${encodeURIComponent(opd.code)}`}
              className="mt-3.5 flex w-full items-center justify-center gap-1 rounded-full border border-subtle bg-surface-muted py-2 text-xs font-semibold text-ink transition-colors hover:border-brand/40 hover:bg-brand/10 hover:text-brand"
            >
              Lihat {opd.appsList.length} Aplikasi
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
