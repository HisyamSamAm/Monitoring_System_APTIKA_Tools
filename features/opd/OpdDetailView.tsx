"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  Server,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";

import { ScreenshotPreview } from "@/shared/components/ui/ScreenshotPreview";
import { fetchApplicationsByOpd } from "@/features/applications/api";
import type { ApplicationRecord } from "@/features/applications/types";
import { computeSslInfo } from "@/features/ssl/ssl-utils";
import { aggregateOpdSummaries } from "./opd-utils";

interface OpdDetailViewProps {
  opdCode: string;
}

export function OpdDetailView({ opdCode }: OpdDetailViewProps) {
  const normalizedCode = decodeURIComponent(opdCode || "").toLowerCase();
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);

  const closeModal = useCallback(() => setSelectedApp(null), []);

  useEffect(() => {
    if (!selectedApp) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", handleKey);
    };
  }, [selectedApp, closeModal]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    fetchApplicationsByOpd(normalizedCode)
      .then((rows) => {
        if (active) setApplications(rows);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || "Gagal memuat data OPD.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [normalizedCode]);

  const opdMetrics = useMemo(() => {
    const summaries = aggregateOpdSummaries(applications);
    return summaries[0] || null;
  }, [applications]);

  if (isLoading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <Loader2 className="h-7 w-7 animate-spin text-brand" />
      </div>
    );
  }

  if (error || !opdMetrics) {
    return (
      <div className="flex flex-col items-center justify-center rounded-card bg-surface p-10 text-center text-ink shadow-soft dark:border dark:border-subtle">
        <h2 className="mb-1 text-lg font-bold">Perangkat Daerah Tidak Ditemukan</h2>
        <p className="mb-5 text-xs text-ink-muted">
          {error || `Tidak ada data aplikasi untuk kode OPD (${normalizedCode.toUpperCase()}).`}
        </p>
        <Link
          href="/opd"
          className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Dashboard OPD
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-hairline pb-5 md:flex-row md:items-center md:justify-between">
        <div>
          <span className="rounded-full bg-brand/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-brand">
            Detail Perangkat Daerah
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{opdMetrics.name}</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Kode OPD: <span className="font-mono uppercase text-ink">{opdMetrics.code}</span>
          </p>
        </div>
        <Link
          href="/opd"
          className="inline-flex items-center gap-2 self-start rounded-full border border-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink shadow-soft transition hover:bg-surface-muted md:self-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard OPD
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="mb-2 flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium uppercase tracking-wider">Total Aplikasi</span>
            <Server className="h-5 w-5 text-brand" />
          </div>
          <div className="text-3xl font-bold text-ink tabular-nums">{opdMetrics.totalApps}</div>
          <p className="mt-1 text-xs text-ink-muted">Terdaftar di database</p>
        </div>

        <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="mb-2 flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium uppercase tracking-wider">Rata-rata Uptime 30H</span>
            <Activity className="h-5 w-5 text-status-online" />
          </div>
          <div
            className={`text-3xl font-bold tabular-nums ${
              opdMetrics.avgUptime == null
                ? "text-ink-muted"
                : opdMetrics.avgUptime < 95
                  ? "text-status-offline"
                  : "text-status-online"
            }`}
          >
            {opdMetrics.avgUptime == null ? "Belum Diukur" : `${opdMetrics.avgUptime.toFixed(2)}%`}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Agregasi PostgreSQL 30 hari</p>
        </div>

        <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="mb-2 flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium uppercase tracking-wider">Rata-rata Latensi</span>
            <Clock className="h-5 w-5 text-status-warning" />
          </div>
          <div className="text-3xl font-bold text-ink tabular-nums">
            {opdMetrics.avgLatencyMs == null ? "—" : opdMetrics.avgLatencyMs}{" "}
            {opdMetrics.avgLatencyMs != null && (
              <span className="text-sm font-normal text-ink-muted">ms</span>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-muted">Waktu respons terakhir</p>
        </div>

        <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="mb-2 flex items-center justify-between text-ink-muted">
            <span className="text-xs font-medium uppercase tracking-wider">Layanan Aktif</span>
            <CheckCircle2 className="h-5 w-5 text-brand" />
          </div>
          <div className="text-3xl font-bold text-ink tabular-nums">
            {opdMetrics.onlineApps}{" "}
            <span className="text-sm font-normal text-ink-muted">/ {opdMetrics.totalApps}</span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
            <span className="inline-block h-2 w-2 rounded-full bg-status-online" />
            <span>{opdMetrics.onlineApps} Aktif</span>
            {opdMetrics.offlineApps > 0 && (
              <>
                <span className="ml-1 inline-block h-2 w-2 rounded-full bg-status-offline" />
                <span>{opdMetrics.offlineApps} Non-Aktif</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-bold text-ink">
          Daftar Aplikasi &amp; Uptime ({applications.length})
        </h2>

        <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
          <div className="divide-y divide-hairline">
            {applications.map((app) => {
              const status = String(app.status || "ONLINE").toUpperCase();
              const isOffline = status === "OFFLINE" || status === "DOWN" || status === "CRITICAL";
              const isWarning = status === "WARNING";
              const statusDotColor = isOffline
                ? "bg-status-offline"
                : isWarning
                  ? "bg-status-warning"
                  : "bg-status-online";

              const sslInfo = computeSslInfo(app.sslValidTo);
              const history = Array.isArray(app.history30d) ? app.history30d : [];

              return (
                <div
                  key={String(app.id)}
                  className="space-y-3 p-5 transition hover:bg-surface-muted/40"
                >
                  <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${statusDotColor}`}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-ink">{app.name}</h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span className="font-semibold uppercase text-ink-secondary">
                            {opdMetrics.code}
                          </span>
                          <span>•</span>
                          <a
                            href={app.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                          >
                            {app.url}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-end text-xs md:self-auto">
                      <button
                        type="button"
                        onClick={() => setSelectedApp(app)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs font-semibold text-brand transition hover:border-brand/40 hover:bg-brand/10"
                      >
                        <Info className="h-3.5 w-3.5" />
                        Detail
                      </button>

                      <div className="text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          RESPONS
                        </span>
                        <span
                          className={`flex items-center justify-end gap-0.5 font-mono font-bold tabular-nums ${
                            isOffline ? "text-status-offline" : "text-ink"
                          }`}
                        >
                          <Zap className="h-3 w-3 text-status-warning" />
                          {isOffline
                            ? "Non-Aktif"
                            : app.lastLatencyMs != null
                              ? `${app.lastLatencyMs}ms`
                              : "—"}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          SSL
                        </span>
                        <span className="flex items-center justify-end gap-1 font-mono font-bold text-status-online tabular-nums">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {sslInfo.daysLeft != null ? `${sslInfo.daysLeft}h` : "—"}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          SLA 30H
                        </span>
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            app.uptimePercent != null && app.uptimePercent < 95
                              ? "text-status-offline"
                              : "text-ink"
                          }`}
                        >
                          {app.uptimePercent != null
                            ? `${app.uptimePercent.toFixed(2)}%`
                            : "Belum Diukur"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {history.length > 0 && (
                    <div className="pt-1">
                      <div className="flex h-5 w-full items-center gap-1">
                        {history.map((day, i) => {
                          const barColor =
                            day.status === "offline"
                              ? "bg-status-offline"
                              : day.status === "warning"
                                ? "bg-status-warning"
                                : "bg-status-online";
                          return (
                            <div
                              key={`${day.date}-${i}`}
                              className={`h-full flex-1 rounded-sm ${barColor} transition hover:opacity-80`}
                              title={`${day.date}: ${day.uptimePercent}%`}
                            />
                          );
                        })}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] font-medium text-ink-muted">
                        <span>{history[0]?.date}</span>
                        <span>{history[history.length - 1]?.date}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selectedApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Detail monitoring ${selectedApp.name}`}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-card border border-subtle bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-hairline bg-surface-muted px-6 py-4">
              <div>
                <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand">
                  Detail Monitoring Layanan
                </span>
                <h3 className="mt-1 text-lg font-bold text-ink">{selectedApp.name}</h3>
                <p className="text-xs text-ink-muted">{selectedApp.url}</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface hover:text-ink"
                aria-label="Tutup dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-6 overflow-y-auto p-6">
              <div>
                <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
                  <Calendar className="h-4 w-4 text-brand" />
                  Rekap Uptime Harian Terbaru (Data Aktual)
                </h4>

                {selectedApp.history30d && selectedApp.history30d.length > 0 ? (
                  <div className="overflow-hidden rounded-2xl border border-hairline">
                    <table className="w-full text-left text-xs text-ink-secondary">
                      <thead className="border-b border-hairline bg-surface-muted font-semibold uppercase text-ink-muted">
                        <tr>
                          <th className="px-4 py-2.5">Tanggal</th>
                          <th className="px-4 py-2.5 text-center">Uptime</th>
                          <th className="px-4 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {selectedApp.history30d.slice(-7).map((row) => (
                          <tr key={row.date} className="hover:bg-surface-muted/50">
                            <td className="px-4 py-2.5 font-mono text-ink">{row.date}</td>
                            <td className="px-4 py-2.5 text-center font-mono font-semibold text-status-online tabular-nums">
                              {row.uptimePercent.toFixed(2)}%
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <span
                                className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  row.status === "offline"
                                    ? "bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#2A1418] dark:text-[#FCA5A5]"
                                    : row.status === "warning"
                                      ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#291E0E] dark:text-[#FCD34D]"
                                      : "bg-[#ECFDF5] text-[#15803D] dark:bg-[#0F261F] dark:text-[#6EE7B7]"
                                }`}
                              >
                                {row.status === "offline"
                                  ? "Non-Aktif"
                                  : row.status === "warning"
                                    ? "Peringatan"
                                    : "Aktif"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-2xl border border-hairline bg-surface-muted p-4 text-xs text-ink-muted">
                    Belum ada rekap harian tersimpan untuk aplikasi ini.
                  </p>
                )}
              </div>

              <ScreenshotPreview src={selectedApp.latestScreenshotUrl} />
            </div>

            <div className="border-t border-hairline bg-surface-muted px-6 py-3 text-right">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-full bg-ink px-5 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-brand"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
