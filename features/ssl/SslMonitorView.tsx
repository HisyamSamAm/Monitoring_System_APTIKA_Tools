"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, Search, XCircle } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { computeSslInfo } from "./ssl-utils";

export function SslMonitorView() {
  const { applications } = useMonitoringData();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "warning" | "valid">("all");

  const services = useMemo(() => {
    return applications
      .filter((app: any) => app.url && app.sslValidTo)
      .map((app: any) => {
        const info = computeSslInfo(app.sslValidTo);
        return {
          id: app.id,
          name: app.name,
          url: app.url,
          opdName: app.department?.name || app.opdName || "Pemerintah Provinsi Jawa Barat",
          sslIssuer: app.sslIssuer || "Unknown CA",
          sslExpiryDays: info.daysLeft ?? 0,
          sslStatus: info.status,
          sslProtocol: app.sslProtocol || "TLS / HTTPS",
        };
      });
  }, [applications]);

  const sslServices = useMemo(() => {
    return services.filter((srv) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          srv.name.toLowerCase().includes(q) ||
          srv.url.toLowerCase().includes(q) ||
          (srv.opdName && srv.opdName.toLowerCase().includes(q)) ||
          (srv.sslIssuer && srv.sslIssuer.toLowerCase().includes(q));
        if (!matches) return false;
      }
      if (filter === "warning" && srv.sslStatus !== "expiring" && srv.sslStatus !== "expired") {
        return false;
      }
      if (filter === "valid" && srv.sslStatus !== "valid") return false;
      return true;
    });
  }, [services, searchQuery, filter]);

  const warningCount = services.filter(
    (s) => s.sslStatus === "expiring" || s.sslStatus === "expired"
  ).length;

  return (
    <div className="space-y-4">
      <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">
                Pemantauan Sertifikat Keamanan SSL/TLS
              </h2>
              {warningCount > 0 && (
                <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-bold text-[#92400E] dark:border-[#92400E]/50 dark:bg-[#291E0E] dark:text-[#FCD34D]">
                  {warningCount} Perlu Perpanjangan
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Deteksi otomatis masa berlaku sertifikat HTTPS pada seluruh domain Pemerintah Jawa
              Barat
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-hairline pt-4">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              placeholder="Cari domain, penerbit SSL, OPD..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-full border border-hairline bg-surface-muted p-1">
            {[
              { key: "all", label: "Semua Sertifikat" },
              { key: "warning", label: `Mendekati Kadaluarsa (${warningCount})` },
              { key: "valid", label: "Valid & Aman" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key as typeof filter)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  filter === tab.key
                    ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-hairline bg-surface-muted/60 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="px-5 py-3">Domain &amp; Layanan</th>
              <th className="px-4 py-3">Perangkat Daerah</th>
              <th className="whitespace-nowrap px-4 py-3">Penerbit Sertifikat (CA)</th>
              <th className="whitespace-nowrap px-4 py-3">Sisa Masa Aktif</th>
              <th className="whitespace-nowrap px-4 py-3">Status Enkripsi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {sslServices.map((srv) => {
              const isExpired = srv.sslStatus === "expired";
              const isWarning = srv.sslStatus === "expiring";

              return (
                <tr key={srv.id} className="transition-colors hover:bg-surface-muted/50">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-ink">{srv.name}</p>
                    <a
                      href={srv.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline"
                    >
                      <Lock className="h-3 w-3 text-status-online" />
                      {srv.url}
                    </a>
                  </td>

                  <td className="px-4 py-3 font-medium text-ink-secondary">{srv.opdName}</td>

                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink-muted">
                    {srv.sslIssuer}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3">
                    {isExpired ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 font-mono text-xs font-bold text-[#B91C1C] dark:border-[#7F1D1D]/50 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
                        <XCircle className="h-3.5 w-3.5" />
                        Kedaluwarsa {Math.abs(srv.sslExpiryDays)} Hari
                      </span>
                    ) : isWarning ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 font-mono text-xs font-bold text-[#92400E] dark:border-[#92400E]/50 dark:bg-[#291E0E] dark:text-[#FCD34D]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {srv.sslExpiryDays} Hari Lagi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-status-online">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {srv.sslExpiryDays} Hari
                      </span>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D] dark:border-[#065F46]/50 dark:bg-[#0F261F] dark:text-[#6EE7B7]">
                      {srv.sslProtocol}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
