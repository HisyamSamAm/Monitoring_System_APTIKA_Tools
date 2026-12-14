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
    return <div className="text-sm text-slate-500">Memuat data OPD...</div>;
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-slate-900">Ringkasan per Perangkat Daerah</h2>
        <Link
          href="/opd"
          className="flex items-center gap-0.5 text-xs font-semibold text-teal-600 hover:underline"
        >
          Lihat Semua PD <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {opds.map((opd) => (
          <Link
            key={opd.code}
            href={`/opd/${encodeURIComponent(opd.code)}`}
            className="flex flex-col justify-between p-3 text-left transition-all rounded-xl border border-slate-200/80 bg-white shadow-sm hover:border-teal-500/50 hover:shadow"
          >
            <div>
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-teal-50 text-teal-600 border border-teal-100/80 flex-shrink-0">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    className="text-xs font-bold text-slate-900 truncate leading-snug"
                    title={opd.name}
                  >
                    {opd.name}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium">{opd.totalApps} App</p>
                </div>
              </div>

              <div className="mt-2.5 space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Online</span>
                  <span className="font-mono font-bold text-emerald-600">{opd.onlineApps}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Warning</span>
                  <span className="font-mono font-bold text-amber-600">{opd.warningApps}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Offline</span>
                  <span className="font-mono font-bold text-red-600">{opd.offlineApps}</span>
                </div>
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1 w-full text-[11px]">
              <div className="flex items-center justify-between text-slate-400">
                <span>Latency</span>
                <span className="font-mono font-semibold text-slate-700">
                  {opd.avgLatencyMs == null ? "—" : `${opd.avgLatencyMs} ms`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Uptime</span>
                <span
                  className={cn(
                    "font-mono font-bold",
                    opd.healthStatus === "critical"
                      ? "text-red-600"
                      : opd.healthStatus === "warning"
                        ? "text-amber-600"
                        : "text-emerald-600"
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
    return <div className="text-sm text-slate-500">Memuat data OPD...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex rounded-lg border border-slate-200 overflow-hidden bg-white">
          {[
            { k: "all", l: "Semua OPD" },
            { k: "healthy", l: "Sehat" },
            { k: "warning", l: "Perhatian" },
            { k: "critical", l: "Kritis" },
          ].map((tab, idx) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setHealthFilter(tab.k)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium transition-colors",
                idx > 0 && "border-l border-slate-200",
                healthFilter === tab.k
                  ? "bg-teal-600 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {tab.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((opd) => (
          <div
            key={opd.code}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-teal-400 transition-all"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-bold text-teal-700 border border-teal-200">
                  {opd.code.toUpperCase()}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                    opd.healthStatus === "critical"
                      ? "bg-red-50 text-red-600 border-red-200"
                      : opd.healthStatus === "warning"
                        ? "bg-amber-50 text-amber-600 border-amber-200"
                        : "bg-emerald-50 text-emerald-600 border-emerald-200"
                  )}
                >
                  {opd.healthStatus === "critical"
                    ? "Kritis"
                    : opd.healthStatus === "warning"
                      ? "Perhatian"
                      : "Sehat"}
                </span>
              </div>

              <h3 className="mt-2 text-xs font-bold text-slate-900 line-clamp-1" title={opd.name}>
                {opd.name}
              </h3>
              <p className="text-[10px] text-slate-400">
                {opd.offlineApps > 0 || opd.warningApps > 0
                  ? `${opd.offlineApps + opd.warningApps} Layanan Non-Aktif / Peringatan`
                  : "Semua Layanan Aktif"}
              </p>

              <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-slate-100 bg-slate-50 p-2 text-center">
                <div>
                  <p className="text-[9px] text-slate-400 font-semibold">Total</p>
                  <p className="font-mono text-xs font-bold text-slate-800">{opd.totalApps}</p>
                </div>
                <div>
                  <p className="text-[9px] text-emerald-600 font-semibold">Online</p>
                  <p className="font-mono text-xs font-bold text-emerald-600">{opd.onlineApps}</p>
                </div>
                <div>
                  <p className="text-[9px] text-red-600 font-semibold">Kendala</p>
                  <p className="font-mono text-xs font-bold text-red-600">
                    {opd.warningApps + opd.offlineApps}
                  </p>
                </div>
              </div>
            </div>

            <Link
              href={`/opd/${encodeURIComponent(opd.code)}`}
              className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200 transition-colors"
            >
              Lihat {opd.appsList.length} Aplikasi
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
