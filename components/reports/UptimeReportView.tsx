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
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/api-client";
import { formatSlaDelta, SLA_STATUS_META, type SlaStatusKey } from "@/lib/sla-utils";

interface UptimeReportItem {
  id: number;
  appName: string;
  url: string;
  opdCode: string;
  opdName: string;
  serviceStatus: "ACTIVE" | "WARNING" | "INACTIVE" | "MAINTENANCE";
  isWafProtected: boolean;
  uptimePercent: number | null;
  successfulChecks: number;
  totalChecks: number;
  slaTargetPercent: number;
  slaDeltaPercent: number | null;
  slaStatus: SlaStatusKey;
  inactiveEventCount: number;
  lastCheckedAt: string | null;
}

interface UptimeReportResponse {
  periodDays: number;
  generatedAt: string;
  summary: {
    avgUptimePercent: number | null;
    compliantCount: number;
    atRiskCount: number;
    breachedCount: number;
    unmeasuredCount: number;
    totalMonitored: number;
    lowestUptime: {
      appId: number;
      appName: string;
      opdCode: string;
      opdName: string;
      uptimePercent: number;
      successfulChecks: number;
      totalChecks: number;
    } | null;
  };
  slaPolicy: {
    defaultTargetPercent: number;
    atRiskMarginPercent: number;
    formula: string;
  };
  departments: Array<{ code: string; name: string }>;
  items: UptimeReportItem[];
}

interface SummaryCardProps {
  label: string;
  value: string | React.ReactNode;
  sub?: string;
  icon: React.ElementType;
  iconClass: string;
}

function SummaryCard({ label, value, sub, icon: Icon, iconClass }: SummaryCardProps) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between text-ink/50 mb-2">
        <span className="text-xs font-semibold uppercase tracking-wider">{label}</span>
        <Icon className={cn("w-5 h-5", iconClass)} />
      </div>
      <div className="text-2xl font-bold text-ink">{value}</div>
      {sub && <p className="text-[11px] text-ink/55 mt-1 leading-snug">{sub}</p>}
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
      const params = new URLSearchParams();
      params.set("days", String(periodDays));
      if (opdFilter !== "all") params.set("opd", opdFilter);
      if (slaFilter !== "all") params.set("slaStatus", slaFilter);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const data = await apiFetch<UptimeReportResponse>(`/api/reports/uptime?${params.toString()}`);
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

  const lastUpdatedWib = report?.generatedAt
    ? new Date(report.generatedAt).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }) + " WIB"
    : "-";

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
      {/* 4 Kartu Ringkasan SLA & Uptime Real-Time */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryCard
          label="Rata-rata Uptime Global"
          value={
            isLoading && !report ? (
              <Loader2 className="w-5 h-5 animate-spin mt-1" />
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
              <Loader2 className="w-5 h-5 animate-spin mt-1" />
            ) : (
              String(summary?.compliantCount ?? 0)
            )
          }
          sub={`Mencapai target ≥ ${(slaPolicy?.defaultTargetPercent ?? 99.5).toFixed(2)}% · ${summary?.unmeasuredCount ?? 0} belum diukur`}
          icon={ShieldCheck}
          iconClass="text-emerald-600"
        />

        <SummaryCard
          label="Layanan Melewati SLA"
          value={
            isLoading && !report ? (
              <Loader2 className="w-5 h-5 animate-spin mt-1" />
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
              <Loader2 className="w-5 h-5 animate-spin mt-1" />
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
          iconClass={lowest && lowest.uptimePercent < 99.5 ? "text-status-offline" : "text-status-online"}
        />
      </div>

      {/* Collapsible Detail Informasi SLA Panel (Mandatory Revision 3a) */}
      <div className="rounded-xl border border-brand/25 bg-white shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSlaInfo((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 text-left bg-brand-soft/30 hover:bg-brand-soft/50 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-brand" />
            <span className="text-xs font-bold text-ink">
              Detail Informasi & Metodologi Perhitungan SLA
            </span>
          </div>
          {showSlaInfo ? (
            <ChevronUp className="w-4 h-4 text-ink/50" />
          ) : (
            <ChevronDown className="w-4 h-4 text-ink/50" />
          )}
        </button>

        {showSlaInfo && (
          <div className="p-4 border-t border-border/60 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg border border-border bg-canvas/50 p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink/50">Target SLA & Rumus</p>
              <p className="font-mono font-bold text-brand text-sm">
                Target Default: {(slaPolicy?.defaultTargetPercent ?? 99.5).toFixed(2)}%
              </p>
              <p className="text-ink/70">
                Rumus: <span className="font-mono font-semibold">{slaPolicy?.formula || "(Cek Berhasil / Total Cek) × 100%"}</span>
              </p>
              <p className="text-[11px] text-ink/55">
                Selisih SLA = Uptime Aktual − Target SLA masing-masing aplikasi.
              </p>
            </div>

            <div className="rounded-lg border border-border bg-canvas/50 p-3 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink/50">Klasifikasi Status SLA</p>
              <div className="space-y-1">
                {(["compliant", "at_risk", "breached", "unmeasured"] as SlaStatusKey[]).map((key) => (
                  <div key={key} className="flex items-start gap-2">
                    <span className={cn("inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold", SLA_STATUS_META[key].badgeClass)}>
                      {SLA_STATUS_META[key].label}
                    </span>
                    <span className="text-[11px] text-ink/65">{SLA_STATUS_META[key].description}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-canvas/50 p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink/50">Akurasi Real-Time</p>
              <p className="text-ink/70 leading-relaxed">
                Perhitungan bersumber langsung dari agregasi pengecekan respons HTTP/HTTPS PostgreSQL. Layanan berstatus{" "}
                <span className="font-semibold">Pemeliharaan</span> atau <span className="font-semibold">Belum Diukur</span>{" "}
                (0 sampel cek) tidak dimasukkan ke ranking <span className="font-semibold">Uptime Terendah</span>.
              </p>
              <p className="font-mono text-[10px] text-ink/50 pt-1">Diperbarui: {lastUpdatedWib}</p>
            </div>
          </div>
        )}
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-4 border-b border-border">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink/40" />
              <input
                type="text"
                placeholder="Cari aplikasi atau OPD..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-border bg-canvas/40 py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink/40 focus:border-brand focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={opdFilter}
              onChange={(e) => setOpdFilter(e.target.value)}
              className="rounded-lg border border-border bg-canvas/40 py-1.5 px-3 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer max-w-[220px]"
            >
              <option value="all">Semua OPD ({departments.length})</option>
              {departments.map((opd) => (
                <option key={opd.code} value={opd.code}>
                  {opd.name}
                </option>
              ))}
            </select>

            <div className="flex rounded-lg border border-border bg-canvas p-0.5">
              {([7, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setPeriodDays(d)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    periodDays === d ? "bg-white text-brand shadow-sm" : "text-ink/55 hover:text-ink"
                  )}
                >
                  {d} Hari
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchReport()}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink/70 hover:bg-border/60"
              title="Segarkan laporan sekarang"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              Segarkan
            </button>
          </div>

          <div className="flex rounded-lg border border-border bg-canvas p-0.5 w-fit overflow-x-auto">
            {SLA_TABS.map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => setSlaFilter(tab.k)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap",
                  slaFilter === tab.k ? "bg-white text-brand shadow-sm" : "text-ink/50 hover:text-ink"
                )}
              >
                {tab.l}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {isLoading && !report ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-ink/50">
            <Loader2 className="h-7 w-7 animate-spin text-brand" />
            <span className="text-xs font-medium">Memuat laporan uptime & SLA real-time...</span>
          </div>
        ) : items.length === 0 ? (
          <EmptyState className="m-4" title="Tidak ada data uptime ditemukan" icon={Shield} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead>
                <tr className="border-b border-border bg-canvas/60">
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
                      className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50 whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => {
                  const slaCfg = SLA_STATUS_META[item.slaStatus] || SLA_STATUS_META.unmeasured;
                  const isExpanded = expandedRowId === item.id;
                  const deltaText = formatSlaDelta(item.slaDeltaPercent);
                  const deltaColor =
                    item.slaDeltaPercent == null
                      ? "text-ink/45"
                      : item.slaDeltaPercent >= 0
                        ? "text-emerald-700"
                        : item.slaStatus === "at_risk"
                          ? "text-amber-700"
                          : "text-red-700";

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                        className="hover:bg-canvas/40 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-ink line-clamp-1">{item.appName}</p>
                            {item.isWafProtected && (
                              <span className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">
                                WAF
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink/65">
                          <span className="line-clamp-1" title={item.opdName}>
                            {item.opdCode.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.uptimePercent == null ? (
                            <span className="font-mono text-xs text-ink/45">Belum Diukur</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 min-w-[60px] max-w-[100px] bg-slate-100 rounded-full h-1.5">
                                <div
                                  className={cn(
                                    "h-1.5 rounded-full",
                                    item.slaStatus === "compliant"
                                      ? "bg-status-online"
                                      : item.slaStatus === "at_risk"
                                        ? "bg-status-warning"
                                        : "bg-status-offline"
                                  )}
                                  style={{ width: `${Math.max(0, Math.min(100, item.uptimePercent))}%` }}
                                />
                              </div>
                              <span className="font-mono font-bold text-xs text-ink">
                                {item.uptimePercent.toFixed(2)}%
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-ink/60">
                          {item.slaTargetPercent.toFixed(2)}%
                        </td>
                        <td className={cn("px-4 py-3 font-mono font-bold", deltaColor)}>
                          {deltaText}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={cn(
                              "font-mono font-bold",
                              item.inactiveEventCount > 0 ? "text-status-offline" : "text-status-online"
                            )}
                          >
                            {item.inactiveEventCount}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              slaCfg.badgeClass
                            )}
                          >
                            {slaCfg.label}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-canvas/50">
                          <td colSpan={7} className="px-4 py-3 text-[11px] text-ink/75">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <span className="font-bold text-ink">Rincian Perhitungan SLA: </span>
                                {item.totalChecks > 0 ? (
                                  <span className="font-mono">
                                    ({item.successfulChecks} cek berhasil / {item.totalChecks} total cek) × 100% ={" "}
                                    <strong>{item.uptimePercent?.toFixed(2)}%</strong> · Target{" "}
                                    {item.slaTargetPercent.toFixed(2)}% · Selisih{" "}
                                    <strong className={deltaColor}>{deltaText}</strong>
                                  </span>
                                ) : (
                                  <span>Belum terdapat catatan pengecekan pada periode {periodDays} hari ini.</span>
                                )}
                              </div>
                              <div className="text-ink/55">
                                OPD: <span className="font-semibold text-ink/80">{item.opdName}</span> · Cek terakhir:{" "}
                                <span className="font-mono">
                                  {item.lastCheckedAt
                                    ? new Date(item.lastCheckedAt).toLocaleString("id-ID") + " WIB"
                                    : "-"}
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-[11px] text-ink/45">
          <span>
            Menampilkan {items.length} dari {summary?.totalMonitored ?? items.length} layanan · Periode: {periodDays} Hari Terakhir (klik baris untuk rincian SLA)
          </span>
          <span className="font-mono">Diperbarui: {lastUpdatedWib}</span>
        </div>
      </div>
    </div>
  );
}
