"use client";

import { useState, useEffect } from "react";
import {
  Download,
  FileText,
  FileSpreadsheet,
  File,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatWibDateTime } from "@/shared/lib/date";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import type { DepartmentOption } from "@/shared/types/common";
import { fetchApplicationsByOpd, fetchDepartments } from "@/features/applications/api";
import { computeSslInfo } from "@/features/ssl/ssl-utils";
import { fetchDisruptionsReport, fetchUptimeReport } from "./api";
import type { ExportRecord } from "./types";
import { escapeHtml, sanitizeCsvCell } from "./export-sanitizer";
import { formatSlaDelta, SLA_STATUS_META, type SlaStatusKey } from "./sla-utils";

const FORMAT_ICONS: Record<string, React.ElementType> = {
  pdf: File,
  xlsx: FileSpreadsheet,
  csv: FileText,
};

const REPORT_TYPES = [
  { value: "uptime", label: "Laporan Uptime & SLA Layanan" },
  { value: "disruption", label: "Laporan Status Aktif & Non-Aktif" },
  { value: "ssl", label: "Audit Sertifikat SSL/TLS" },
];

const FORMATS = [
  { value: "pdf", label: "PDF", icon: File },
  { value: "xlsx", label: "Excel (.xls)", icon: FileSpreadsheet },
  { value: "csv", label: "CSV", icon: FileText },
];

export function ExportReportView() {
  const { departments, applications } = useMonitoringData();
  const [reportType, setReportType] = useState("uptime");
  const [format, setFormat] = useState("csv");
  const [periodDays, setPeriodDays] = useState<7 | 30 | 90>(30);
  const [opdCode, setOpdCode] = useState("all");
  const [isGenerating, setIsGenerating] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const [history, setHistory] = useState<ExportRecord[]>([]);
  const [fallbackDepartments, setFallbackDepartments] = useState<DepartmentOption[]>([]);

  useEffect(() => {
    if (departments.length > 0) return;
    fetchDepartments()
      .then((list) => setFallbackDepartments(list))
      .catch((err) => console.error("Gagal memuat daftar OPD:", err));
  }, [departments.length]);

  const opdOptions = departments.length > 0 ? departments : fallbackDepartments;

  const showToast = (ok: boolean, msg: string) => {
    setToastMsg({ ok, msg });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const triggerDownload = (record: ExportRecord) => {
    const ext = record.format || "csv";
    const baseName = record.fileName.replace(/\.[^/.]+$/, "");

    if (ext === "pdf") {
      const thead = `<tr>${record.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>`;
      const tbody = record.rows
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
        .join("");

      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(record.fileName)}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 24px; color: #1e293b; }
  h2 { color: #0284c7; margin-bottom: 4px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; font-size: 11px; }
  th { background-color: #f1f5f9; color: #334155; }
  .footer { margin-top: 24px; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
</style>
</head>
<body>
  <h2>PEMERINTAH PROVINSI JAWA BARAT</h2>
  <p style="margin:0;font-weight:bold;font-size:13px;">Dinas Komunikasi dan Informatika (APTIKA)</p>
  <div class="meta">
    <p><b>Jenis Laporan:</b> ${escapeHtml(record.reportTypeLabel)}</p>
    <p><b>Periode:</b> ${record.periodDays} Hari Terakhir · <b>OPD:</b> ${escapeHtml(record.opdLabel)}</p>
    <p><b>Waktu Ekspor:</b> ${escapeHtml(record.createdAt)} · <b>Total Baris:</b> ${record.rowCount}</p>
  </div>
  <table><thead>${thead}</thead><tbody>${tbody}</tbody></table>
  <div class="footer">Dokumen digenerate langsung dari data database Monitoring System APTIKA.</div>
</body>
</html>`;
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.srcdoc = html;
      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(cleanup, 1000);
        }
      };
      document.body.appendChild(iframe);
      return;
    }

    let content = "";
    let mimeType = "text/csv;charset=utf-8;";
    let downloadExt = "csv";

    if (ext === "xlsx") {
      const thead = `<tr style="background-color:#0284c7;color:#ffffff;">${record.headers
        .map((h) => `<th>${escapeHtml(h)}</th>`)
        .join("")}</tr>`;
      const tbody = record.rows
        .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
        .join("");

      content = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"/></head><body><h3>${escapeHtml(
        record.reportTypeLabel
      )}</h3><p>OPD: ${escapeHtml(record.opdLabel)} · Periode: ${record.periodDays} Hari · Dibuat: ${escapeHtml(
        record.createdAt
      )}</p><table border="1">${thead}${tbody}</table></body></html>`;
      mimeType = "application/vnd.ms-excel;charset=utf-8;";
      downloadExt = "xls";
    } else {
      const headerLine = record.headers.map(sanitizeCsvCell).join(",");
      const dataLines = record.rows.map((r) => r.map(sanitizeCsvCell).join(","));
      content = [headerLine, ...dataLines].join("\n");
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${baseName}.${downloadExt}`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setToastMsg(null);
    try {
      let headers: string[] = [];
      let rows: string[][] = [];

      if (reportType === "uptime") {
        const res = await fetchUptimeReport({
          days: periodDays,
          opd: opdCode,
        });
        headers = [
          "Aplikasi",
          "Perangkat Daerah",
          "Uptime Aktual (%)",
          "Target SLA (%)",
          "Selisih SLA",
          "Frekuensi Non-Aktif",
          "Status SLA",
        ];
        rows = (res.items || []).map((item) => [
          String(item.appName || ""),
          String(item.opdName || item.opdCode || ""),
          item.uptimePercent == null ? "Belum Diukur" : `${Number(item.uptimePercent).toFixed(2)}%`,
          `${Number(item.slaTargetPercent ?? 99.5).toFixed(2)}%`,
          formatSlaDelta(item.slaDeltaPercent),
          String(item.inactiveEventCount ?? 0),
          SLA_STATUS_META[item.slaStatus as SlaStatusKey]?.label || "Belum Diukur",
        ]);
      } else if (reportType === "disruption") {
        const res = await fetchDisruptionsReport({
          months: periodDays >= 90 ? 6 : 3,
          opd: opdCode,
        });
        headers = ["Kode", "Aplikasi", "Perangkat Daerah", "Status", "Waktu Mulai", "Waktu Pulih", "Durasi", "Penyebab"];
        rows = (res.events || []).map((ev) => [
          String(ev.ticketNumber || ""),
          String(ev.appName || ""),
          String(ev.opdName || ""),
          ev.serviceStatus === "ACTIVE" ? "Aktif (Pulih)" : "Non-Aktif",
          formatWibDateTime(ev.createdAt),
          formatWibDateTime(ev.resolvedAt),
          String(ev.duration || "-"),
          String(ev.cause || "-"),
        ]);
      } else {
        const scoped = opdCode === "all" ? applications : await fetchApplicationsByOpd(opdCode);
        headers = ["Aplikasi", "URL", "Perangkat Daerah", "Penerbit SSL", "Berlaku Hingga", "Sisa Hari"];
        rows = scoped
          .filter((a: any) => a.sslValidTo)
          .map((a: any) => {
            const { daysLeft } = computeSslInfo(a.sslValidTo);
            return [
              String(a.name || ""),
              String(a.url || ""),
              String(a.department?.name || "-"),
              String(a.sslIssuer || "Unknown CA"),
              formatWibDateTime(a.sslValidTo),
              daysLeft == null ? "-" : `${daysLeft} hari`,
            ];
          });
      }

      const selectedOpdName =
        opdCode === "all"
          ? "Semua OPD (Agregat)"
          : opdOptions.find((o) => o.code === opdCode)?.name || opdCode;
      const reportLabel = REPORT_TYPES.find((r) => r.value === reportType)?.label || "Laporan Sistem";
      const stamp = new Date().toISOString().slice(0, 10);

      const newRecord: ExportRecord = {
        id: `exp-${Date.now()}`,
        fileName: `Laporan_${reportType}_${opdCode === "all" ? "Jabar" : opdCode}_${stamp}.${format}`,
        reportType,
        reportTypeLabel: reportLabel,
        periodDays,
        opdCode,
        opdLabel: selectedOpdName,
        createdAt: formatWibDateTime(new Date()),
        rowCount: rows.length,
        format,
        headers,
        rows,
      };

      setHistory((prev) => [newRecord, ...prev]);
      triggerDownload(newRecord);
      showToast(true, `Laporan berhasil dibuat (${rows.length} baris data aktual) dan diunduh.`);
    } catch (err: any) {
      showToast(false, err?.message || "Gagal mengambil data laporan dari server.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      {toastMsg && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold",
            toastMsg.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          )}
        >
          {toastMsg.ok ? (
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 flex-shrink-0" />
          )}
          {toastMsg.msg}
        </div>
      )}

      <div className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-ink">Generator Ekspor Laporan Aktual</h3>
          <p className="text-xs text-ink/45">
            Ekspor langsung data real-time dari database PostgreSQL dalam format PDF, Excel, atau CSV
          </p>
        </div>

        <div>
          <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-2">
            Jenis Laporan
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {REPORT_TYPES.map((rt) => (
              <label
                key={rt.value}
                className={cn(
                  "flex items-center justify-between cursor-pointer rounded-xl border p-3.5 text-xs font-semibold transition-all",
                  reportType === rt.value
                    ? "border-brand bg-brand-soft/30 text-brand ring-1 ring-brand"
                    : "border-border text-ink hover:bg-canvas"
                )}
              >
                <span>{rt.label}</span>
                <input
                  type="radio"
                  name="reportType"
                  value={rt.value}
                  checked={reportType === rt.value}
                  onChange={() => setReportType(rt.value)}
                  className="accent-brand"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">
              Periode Laporan
            </label>
            <select
              value={periodDays}
              onChange={(e) => setPeriodDays(Number(e.target.value) as 7 | 30 | 90)}
              className="w-full rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
            >
              <option value={7}>7 Hari Terakhir</option>
              <option value={30}>30 Hari Terakhir</option>
              <option value={90}>90 Hari Terakhir</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">
              Perangkat Daerah
            </label>
            <select
              value={opdCode}
              onChange={(e) => setOpdCode(e.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
            >
              <option value="all">Semua OPD ({opdOptions.length})</option>
              {opdOptions.map((opd) => (
                <option key={opd.code} value={opd.code}>
                  {opd.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">
              Format Ekspor
            </label>
            <div className="flex gap-2">
              {FORMATS.map((f) => {
                const FIcon = f.icon;
                return (
                  <label
                    key={f.value}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 cursor-pointer rounded-xl border p-2 text-xs font-semibold transition-all",
                      format === f.value
                        ? "border-brand bg-brand-soft/30 text-brand ring-1 ring-brand"
                        : "border-border text-ink hover:bg-canvas"
                    )}
                  >
                    <FIcon className="h-3.5 w-3.5" />
                    {f.label}
                    <input
                      type="radio"
                      name="format"
                      value={f.value}
                      checked={format === f.value}
                      onChange={() => setFormat(f.value)}
                      className="hidden"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border">
          <p className="text-[11px] text-ink/50">
            Seluruh angka diambil langsung dari database dan disanitasi dari formula CSV / HTML injection.
          </p>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand/90 transition-colors disabled:opacity-60"
          >
            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {isGenerating ? "Memproses..." : "Buat & Unduh Laporan"}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-ink">Riwayat Ekspor Sesi Ini</h3>
            <p className="text-xs text-ink/45">Unduh ulang laporan yang baru saja digenerate</p>
          </div>
          <Clock className="h-4 w-4 text-ink/30" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead>
              <tr className="border-b border-border bg-canvas/60">
                {["Nama File", "Jenis Laporan", "OPD", "Jumlah Baris", "Dibuat Pada", "Aksi"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink/40 text-xs">
                    Belum ada laporan yang diekspor pada sesi ini.
                  </td>
                </tr>
              ) : (
                history.map((item) => {
                  const FIcon = FORMAT_ICONS[item.format] || File;
                  return (
                    <tr key={item.id} className="hover:bg-canvas/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FIcon className="h-4 w-4 text-ink/40 flex-shrink-0" />
                          <span className="font-mono text-[10px] text-ink/80 line-clamp-1 max-w-[220px]">
                            {item.fileName}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink/70">{item.reportTypeLabel}</td>
                      <td className="px-4 py-3 text-ink/60">{item.opdLabel}</td>
                      <td className="px-4 py-3 font-mono text-ink/60">{item.rowCount} baris</td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink/60 whitespace-nowrap">
                        {item.createdAt}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => triggerDownload(item)}
                            className="inline-flex items-center gap-1 text-brand hover:underline text-[11px] font-semibold"
                          >
                            <Download className="h-3 w-3" /> Unduh
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                            className="inline-flex items-center gap-1 text-red-600 hover:underline text-[11px] font-semibold"
                          >
                            <Trash2 className="h-3 w-3" /> Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
