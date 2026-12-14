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
      <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-border bg-white">
        <Loader2 className="w-7 h-7 animate-spin text-teal-600" />
      </div>
    );
  }

  if (error || !opdMetrics) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-10 text-center text-slate-700">
        <h2 className="text-lg font-bold mb-1">Perangkat Daerah Tidak Ditemukan</h2>
        <p className="text-xs text-slate-500 mb-5">
          {error || `Tidak ada data aplikasi untuk kode OPD (${normalizedCode.toUpperCase()}).`}
        </p>
        <Link
          href="/opd"
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Dashboard OPD
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <span className="text-xs font-semibold tracking-wider text-teal-600 uppercase bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
            Detail Perangkat Daerah
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">{opdMetrics.name}</h1>
          <p className="text-xs text-slate-500 mt-1">
            Kode OPD: <span className="font-mono text-slate-700 uppercase">{opdMetrics.code}</span>
          </p>
        </div>
        <Link
          href="/opd"
          className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Dashboard OPD
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Total Aplikasi</span>
            <Server className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">{opdMetrics.totalApps}</div>
          <p className="text-xs text-slate-400 mt-1">Terdaftar di database</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Rata-rata Uptime 30H</span>
            <Activity className="w-5 h-5 text-emerald-600" />
          </div>
          <div
            className={`text-3xl font-bold ${
              opdMetrics.avgUptime == null
                ? "text-slate-400"
                : opdMetrics.avgUptime < 95
                  ? "text-red-600"
                  : "text-emerald-600"
            }`}
          >
            {opdMetrics.avgUptime == null ? "Belum Diukur" : `${opdMetrics.avgUptime.toFixed(2)}%`}
          </div>
          <p className="text-xs text-slate-400 mt-1">Agregasi PostgreSQL 30 hari</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Rata-rata Latensi</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">
            {opdMetrics.avgLatencyMs == null ? "—" : opdMetrics.avgLatencyMs}{" "}
            {opdMetrics.avgLatencyMs != null && (
              <span className="text-sm font-normal text-slate-500">ms</span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">Waktu respons terakhir</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Layanan Aktif</span>
            <CheckCircle2 className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">
            {opdMetrics.onlineApps}{" "}
            <span className="text-sm font-normal text-slate-400">/ {opdMetrics.totalApps}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            <span>{opdMetrics.onlineApps} Aktif</span>
            {opdMetrics.offlineApps > 0 && (
              <>
                <span className="inline-block w-2 h-2 rounded-full bg-red-500 ml-1" />
                <span>{opdMetrics.offlineApps} Non-Aktif</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Daftar Aplikasi &amp; Uptime ({applications.length})
        </h2>

        <div className="space-y-4">
          {applications.map((app) => {
            const status = String(app.status || "ONLINE").toUpperCase();
            const isOffline = status === "OFFLINE" || status === "DOWN" || status === "CRITICAL";
            const isWarning = status === "WARNING";
            const statusDotColor = isOffline
              ? "bg-red-500"
              : isWarning
                ? "bg-amber-500"
                : "bg-emerald-500";

            const sslInfo = computeSslInfo(app.sslValidTo);
            const history = Array.isArray(app.history30d) ? app.history30d : [];

            return (
              <div
                key={String(app.id)}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0 ${statusDotColor}`} />
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{app.name}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span className="font-semibold text-slate-700 uppercase">
                          {opdMetrics.code}
                        </span>
                        <span>•</span>
                        <a
                          href={app.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-500 hover:text-teal-600 hover:underline inline-flex items-center gap-1 font-mono text-xs"
                        >
                          {app.url}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end md:self-auto text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition shadow-sm"
                    >
                      <Info className="w-3.5 h-3.5 text-teal-600" />
                      Detail
                    </button>

                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        RESPONS
                      </span>
                      <span
                        className={`font-mono font-bold flex items-center justify-end gap-0.5 ${
                          isOffline ? "text-red-600" : "text-slate-800"
                        }`}
                      >
                        <Zap className="w-3 h-3 text-amber-500" />
                        {isOffline
                          ? "Non-Aktif"
                          : app.lastLatencyMs != null
                            ? `${app.lastLatencyMs}ms`
                            : "—"}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        SSL
                      </span>
                      <span className="font-mono font-bold text-emerald-600 flex items-center justify-end gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {sslInfo.daysLeft != null ? `${sslInfo.daysLeft}h` : "—"}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        SLA 30H
                      </span>
                      <span
                        className={`font-mono font-bold text-sm ${
                          app.uptimePercent != null && app.uptimePercent < 95
                            ? "text-red-600"
                            : "text-slate-900"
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
                  <div className="pt-2">
                    <div className="flex items-center gap-1 h-5 w-full">
                      {history.map((day, i) => {
                        const barColor =
                          day.status === "offline"
                            ? "bg-red-500"
                            : day.status === "warning"
                              ? "bg-amber-500"
                              : "bg-emerald-500";
                        return (
                          <div
                            key={`${day.date}-${i}`}
                            className={`h-full flex-1 rounded-sm ${barColor} hover:opacity-80 transition`}
                            title={`${day.date}: ${day.uptimePercent}%`}
                          />
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 font-medium">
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

      {selectedApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Detail monitoring ${selectedApp.name}`}
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div>
                <span className="text-[10px] font-bold text-teal-600 uppercase tracking-wider bg-teal-100/60 px-2.5 py-0.5 rounded-full border border-teal-200">
                  Detail Monitoring Layanan
                </span>
                <h3 className="text-lg font-bold text-slate-900 mt-1">{selectedApp.name}</h3>
                <p className="text-xs text-slate-500 font-mono">{selectedApp.url}</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition"
                aria-label="Tutup dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-teal-600" />
                  Rekap Uptime Harian Terbaru (Data Aktual)
                </h4>

                {selectedApp.history30d && selectedApp.history30d.length > 0 ? (
                  <div className="overflow-hidden border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left text-slate-700">
                      <thead className="bg-slate-100 text-slate-500 uppercase font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4">Tanggal</th>
                          <th className="py-2.5 px-4 text-center">Uptime</th>
                          <th className="py-2.5 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedApp.history30d.slice(-7).map((row) => (
                          <tr key={row.date} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-mono text-slate-800">{row.date}</td>
                            <td className="py-2.5 px-4 text-center font-mono text-emerald-600 font-semibold">
                              {row.uptimePercent.toFixed(2)}%
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                  row.status === "offline"
                                    ? "bg-red-100 text-red-700"
                                    : row.status === "warning"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-100 text-emerald-800"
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
                  <p className="text-xs text-slate-500 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    Belum ada rekap harian tersimpan untuk aplikasi ini.
                  </p>
                )}
              </div>

              <ScreenshotPreview src={selectedApp.latestScreenshotUrl} />
            </div>

            <div className="border-t border-slate-200 px-6 py-3 bg-slate-50 text-right">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 transition"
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
