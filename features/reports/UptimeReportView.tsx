"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  Activity,
  TrendingUp,
  AlertTriangle,
  ShieldCheck,
  Shield,
  Loader2,
  Info,
  ChevronDown,
  ChevronUp,
  RefreshCcw,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatWibDateTime } from "@/shared/lib/date";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { fetchUptimeReport } from "./api";
import type { UptimeReportResponse } from "./types";
import { formatSlaDelta, SLA_STATUS_META, type SlaStatusKey } from "./sla-utils";

interface SummaryCardProps {
  label: string;
  value: string | React.ReactNode;
  sub?: string;
  icon: React.ElementType;
  iconClass: string;
}

function SummaryCard({ label, value, sub, icon: Icon, iconClass }: SummaryCardProps) {
  return (
    <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
      <div className="mb-2 flex items-center justify-between text-ink-muted">
        <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
        <Icon className={cn("h-5 w-5", iconClass)} />
      </div>
      <div className="text-2xl font-bold text-ink tabular-nums">{value}</div>
      {sub && <p className="mt-1 text-[11px] leading-snug text-ink-muted">{sub}</p>}
    </div>
  );
}

export function UptimeReportView() {
  const [periodDays, setPeriodDays] = useState<7 | 30 | 90>(30);
  const [searchQuery, setSearchQuery] = useState("");
  const [opdFilter, setOpdFilter] = useState("all");
  const [slaFilter, setSlaFilter] = useState<"all" | SlaStatusKey>("all");
  const [showSlaInfo, setShowSlaInfo] = useState(true);
  const [expandedRowId, setExpandedRowId] = useState<number | null>(null);

  const [report, setReport] = useState<UptimeReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    try {
      const data = await fetchUptimeReport({
        days: periodDays,
        opd: opdFilter,
        slaStatus: slaFilter,
        search: searchQuery,
      });
      setReport(data);
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Gagal memuat laporan uptime real-time.");
    } finally {
      setIsLoading(false);
    }
  }, [periodDays, opdFilter, slaFilter, searchQuery]);

  useEffect(() => {
    setIsLoading(true);
    const debounce = setTimeout(() => {
      fetchReport();
    }, 150);
    return () => clearTimeout(debounce);
  }, [fetchReport]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchReport();
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [fetchReport]);

  const summary = report?.summary;
  const items = report?.items || [];
  const departments = report?.departments || [];
  const slaPolicy = report?.slaPolicy;

  const lastUpdatedWib = formatWibDateTime(report?.generatedAt);

  const SLA_TABS: Array<{ k: "all" | SlaStatusKey; l: string }> = [
    { k: "all", l: "Semua" },
    { k: "compliant", l: "Sesuai SLA" },
    { k: "at_risk", l: "Mendekati Batas" },
    { k: "breached", l: "Melewati SLA" },
    { k: "unmeasured", l: "Belum Diukur" },
  ];

  const lowest = summary?.lowestUptime;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          label="Rata-rata Uptime Global"
          value={
            isLoading && !report ? (
              <Loader2 className="mt-1 h-5 w-5 animate-spin" />
            ) : summary?.avgUptimePercent != null ? (
              `${summary.avgUptimePercent.toFixed(2)}%`
            ) : (
              "Belum Ada Data"
            )
          }
          sub={`Periode ${periodDays} hari terakhir · ${summary?.totalMonitored ?? 0} layanan`}
          icon={Activity}
          iconClass="text-status-online"
        />

        <SummaryCard
          label="Layanan Sesuai SLA"
          value={
            isLoading && !report ? (
              <Loader2 className="mt-1 h-5 w-5 animate-spin" />
            ) : (
              String(summary?.compliantCount ?? 0)
            )
          }
          sub={`Mencapai target ≥ ${(slaPolicy?.defaultTargetPercent ?? 99.5).toFixed(2)}% · ${summary?.unmeasuredCount ?? 0} belum diukur`}
          icon={ShieldCheck}
          iconClass="text-status-online"
        />

        <SummaryCard
          label="Layanan Melewati SLA"
          value={
            isLoading && !report ? (
              <Loader2 className="mt-1 h-5 w-5 animate-spin" />
            ) : (
              String(summary?.breachedCount ?? 0)
            )
          }
          sub={`${summary?.atRiskCount ?? 0} mendekati batas · dari ${summary?.totalMonitored ?? 0} layanan`}
          icon={AlertTriangle}
          iconClass="text-status-offline"
        />

        <SummaryCard
          label="Uptime Terendah"
          value={
            isLoading && !report ? (
              <Loader2 className="mt-1 h-5 w-5 animate-spin" />
            ) : lowest ? (
              `${lowest.uptimePercent.toFixed(2)}%`
            ) : (
              "Belum Ada Data"
            )
          }
          sub={
            lowest
              ? `${lowest.appName} (${lowest.opdCode.toUpperCase()}) · ${lowest.successfulChecks}/${lowest.totalChecks} cek`
              : "Menunggu hasil pengecekan layanan aktif"
          }
          icon={TrendingUp}
          iconClass={
            lowest && lowest.uptimePercent < 99.5 ? "text-status-offline" : "text-status-online"
          }
        />
      </div>

      <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <button
          type="button"
          onClick={() => setShowSlaInfo((prev) => !prev)}
          className="flex w-full items-center justify-between bg-surface-muted/70 px-5 py-3.5 text-left transition-colors hover:bg-surface-muted"
        >
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-brand" />
            <span className="text-xs font-bold text-ink">
              Detail Informasi &amp; Metodologi Perhitungan SLA
            </span>
          </div>
          {showSlaInfo ? (
            <ChevronUp className="h-4 w-4 text-ink-muted" />
          ) : (
            <ChevronDown className="h-4 w-4 text-ink-muted" />
          )}
        </button>

        {showSlaInfo && (
          <div className="grid grid-cols-1 gap-4 border-t border-hairline p-5 text-xs md:grid-cols-3">
            <div className="space-y-1 rounded-2xl border border-hairline bg-surface-muted/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Target SLA &amp; Rumus
              </p>
              <p className="font-mono text-sm font-bold text-brand">
                Target Default: {(slaPolicy?.defaultTargetPercent ?? 99.5).toFixed(2)}%
              </p>
              <p className="text-ink-secondary">
                Rumus:{" "}
                <span className="font-mono font-semibold">
                  {slaPolicy?.formula || "(Cek Berhasil / Total Cek) × 100%"}
                </span>
              </p>
              <p className="text-[11px] text-ink-muted">
                Selisih SLA = Uptime Aktual − Target SLA masing-masing aplikasi.
              </p>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-hairline bg-surface-muted/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Klasifikasi Status SLA
              </p>
              <div className="space-y-1.5">
                {(["compliant", "at_risk", "breached", "unmeasured"] as SlaStatusKey[]).map(
                  (key) => (
                    <div key={key} className="flex items-start gap-2">
                      <span
                        className={cn(
                          "inline-flex shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          SLA_STATUS_META[key].badgeClass
                        )}
                      >
                        {SLA_STATUS_META[key].label}
                      </span>
                      <span className="text-[11px] text-ink-secondary">
                        {SLA_STATUS_META[key].description}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="space-y-1 rounded-2xl border border-hairline bg-surface-muted/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Akurasi Real-Time
              </p>
              <p className="leading-relaxed text-ink-secondary">
                Perhitungan bersumber langsung dari agregasi pengecekan respons HTTP/HTTPS
                PostgreSQL. Layanan berstatus <span className="font-semibold text-ink">Pemeliharaan</span>{" "}
                atau <span className="font-semibold text-ink">Belum Diukur</span> (0 sampel cek)
                tidak dimasukkan ke ranking <span className="font-semibold text-ink">Uptime Terendah</span>.
              </p>
              <p className="pt-1 font-mono text-[10px] text-ink-muted">
                Diperbarui: {lastUpdatedWib}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <div className="flex flex-col justify-between gap-3 border-b border-hairline p-4 sm:px-5 xl:flex-row xl:items-center">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                placeholder="Cari aplikasi atau OPD..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <select
              value={opdFilter}
              onChange={(e) => setOpdFilter(e.target.value)}
              className="max-w-[220px] cursor-pointer rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
            >
              <option value="all">Semua OPD ({departments.length})</option>
              {departments.map((opd) => (
                <option key={opd.code} value={opd.code}>
                  {opd.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-full border border-hairline bg-surface-muted p-1">
              {([7, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPeriodDays(d)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                    periodDays === d
                      ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  {d} Hari
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchReport()}
              className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-muted px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface"
              title="Segarkan laporan sekarang"
            >
              <RefreshCcw className="h-3.5 w-3.5" />
              Segarkan
            </button>
          </div>

          <div className="flex w-fit items-center gap-1 overflow-x-auto rounded-full border border-hairline bg-surface-muted p-1">
            {SLA_TABS.map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => setSlaFilter(tab.k)}
                className={cn(
                  "whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  slaFilter === tab.k
                    ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.l}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C] dark:border-[#7F1D1D]/50 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        {isLoading && !report ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-ink-muted">
            <Loader2 className="h-7 w-7 animate-spin text-brand" />
            <span className="text-xs font-medium">Memuat laporan uptime &amp; SLA real-time...</span>
          </div>
        ) : items.length === 0 ? (
          <EmptyState className="m-5" title="Tidak ada data uptime ditemukan" icon={Shield} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-surface-muted/60">
                  {[
                    "Aplikasi",
                    "Perangkat Daerah",
                    "Uptime Aktual (%)",
                    "Target SLA",
                    "Selisih SLA",
                    "Frekuensi Non-Aktif",
                    "Status SLA",
                  ].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {items.map((item) => {
                  const slaCfg = SLA_STATUS_META[item.slaStatus] || SLA_STATUS_META.unmeasured;
                  const isExpanded = expandedRowId === item.id;
                  const deltaText = formatSlaDelta(item.slaDeltaPercent);
                  const deltaColor =
                    item.slaDeltaPercent == null
                      ? "text-ink-muted"
                      : item.slaDeltaPercent >= 0
                        ? "text-status-online"
                        : item.slaStatus === "at_risk"
                          ? "text-status-warning"
                          : "text-status-offline";

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                        className="cursor-pointer transition-colors hover:bg-surface-muted/50"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <p className="line-clamp-1 font-semibold text-ink">{item.appName}</p>
                            {item.isWafProtected && (
                              <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0.5 text-[9px] font-bold text-[#1D4ED8] dark:border-[#1E40AF]/50 dark:bg-[#172554]/50 dark:text-[#93C5FD]">
                                WAF
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          <span className="line-clamp-1" title={item.opdName}>
                            {item.opdCode.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.uptimePercent == null ? (
                            <span className="font-mono text-xs text-ink-muted">Belum Diukur</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 min-w-[60px] max-w-[100px] flex-1 rounded-full bg-surface-muted">
                                <div
                                  className={cn(
                                    "h-1.5 rounded-full",
                                    item.slaStatus === "compliant"
                                      ? "bg-status-online"
                                      : item.slaStatus === "at_risk"
                                        ? "bg-status-warning"
                                        : "bg-status-offline"
                                  )}
                                  style={{
                                    width: `${Math.max(0, Math.min(100, item.uptimePercent))}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono text-xs font-bold text-ink tabular-nums">
                                {item.uptimePercent.toFixed(2)}%
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-ink-secondary tabular-nums">
                          {item.slaTargetPercent.toFixed(2)}%
                        </td>
                        <td className={cn("px-4 py-3 font-mono font-bold tabular-nums", deltaColor)}>
                          {deltaText}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={cn(
                              "font-mono font-bold tabular-nums",
                              item.inactiveEventCount > 0
                                ? "text-status-offline"
                                : "text-status-online"
                            )}
                          >
                            {item.inactiveEventCount}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                              slaCfg.badgeClass
                            )}
                          >
                            {slaCfg.label}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-surface-muted/60">
                          <td colSpan={7} className="px-5 py-3 text-[11px] text-ink-secondary">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <span className="font-bold text-ink">
                                  Rincian Perhitungan SLA:{" "}
                                </span>
                                {item.totalChecks > 0 ? (
                                  <span className="font-mono">
                                    ({item.successfulChecks} cek berhasil / {item.totalChecks} total
                                    cek) × 100% = <strong>{item.uptimePercent?.toFixed(2)}%</strong>{" "}
                                    · Target {item.slaTargetPercent.toFixed(2)}% · Selisih{" "}
                                    <strong className={deltaColor}>{deltaText}</strong>
                                  </span>
                                ) : (
                                  <span>
                                    Belum terdapat catatan pengecekan pada periode {periodDays} hari
                                    ini.
                                  </span>
                                )}
                              </div>
                              <div className="text-ink-muted">
                                OPD:{" "}
                                <span className="font-semibold text-ink">{item.opdName}</span> · Cek
                                terakhir:{" "}
                                <span className="font-mono">
                                  {formatWibDateTime(item.lastCheckedAt)}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-3 text-[11px] text-ink-muted">
          <span>
            Menampilkan {items.length} dari {summary?.totalMonitored ?? items.length} layanan ·
            Periode: {periodDays} Hari Terakhir (klik baris untuk rincian SLA)
          </span>
          <span className="font-mono">Diperbarui: {lastUpdatedWib}</span>
        </div>
      </div>
    </div>
  );
}
