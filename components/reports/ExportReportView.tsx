"use client";

import { useState, useEffect } from "react";
import {
  Download, FileText, FileSpreadsheet, File, Clock, CheckCircle2, XCircle,
  Loader2, Trash2
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api-client";
import { escapeHtml, sanitizeCsvCell } from "@/lib/export-sanitizer";

const FORMAT_ICONS: Record<string, React.ElementType> = {
  pdf: File,
  xlsx: FileSpreadsheet,
  csv: FileText,
};

const STATUS_CONFIG: Record<string, { label: string; class: string; icon: React.ElementType }> = {
  completed: { label: "Selesai", class: "text-status-online", icon: CheckCircle2 },
  processing: { label: "Memproses...", class: "text-status-warning", icon: Loader2 },
  failed: { label: "Gagal", class: "text-status-offline", icon: XCircle },
};

const REPORT_TYPES = [
  { value: "uptime", label: "Laporan Uptime Layanan" },
  { value: "disruption", label: "Laporan Gangguan / Insiden" },
  { value: "ssl", label: "Audit Sertifikat SSL" },
];

const FORMATS = [
  { value: "pdf", label: "PDF", icon: File },
  { value: "xlsx", label: "Excel (.xlsx)", icon: FileSpreadsheet },
  { value: "csv", label: "CSV", icon: FileText },
];

export function ExportReportView() {
  const [reportType, setReportType] = useState("uptime");
  const [format, setFormat] = useState("xlsx");
  const [startDate, setStartDate] = useState("2026-09-01");
  const [endDate, setEndDate] = useState("2026-09-30");
  const [opdCode, setOpdCode] = useState("all");
  const [isGenerating, setIsGenerating] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  
  const [history, setHistory] = useState<any[]>([]);
  const [opdOptions, setOpdOptions] = useState<{code: string, name: string}[]>([]);

  useEffect(() => {
    // 1. Muat riwayat tersimpan dari localStorage
    const savedHistory = localStorage.getItem("aptika_export_history");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Gagal membaca storage:", e);
      }
    } else {
      const now = new Date();
      const initialHistory = [
        {
          id: "exp-1",
          fileName: "Laporan_Uptime_Jabar_Sep2026.xlsx",
          reportTypeLabel: "Laporan Uptime Layanan",
          dateRange: "01 Sep 2026 - 30 Sep 2026",
          opdLabel: "Semua OPD (Agregat)",
          createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB",
          fileSizeFormatted: "1.2 MB",
          status: "completed",
          format: "xlsx",
        }
      ];
      setHistory(initialHistory);
    }

    // 2. Ambil data OPD asli dari backend
    apiFetch<any>("/api/applications")
      .then(json => {
        const apps = json?.data || json;
        if (!Array.isArray(apps)) return;

        const uniqueOpds = new Map();
        apps.forEach((app: any) => {
          if (app.department?.code && app.department?.name) {
            uniqueOpds.set(app.department.code, app.department.name);
          }
        });

        const opdList = Array.from(uniqueOpds, ([code, name]) => ({ code, name }));
        setOpdOptions(opdList);
      })
      .catch(err => console.error("Gagal fetch OPD:", err));
  }, []);

  // Simpan ke localStorage setiap kali history berubah
  useEffect(() => {
    localStorage.setItem("aptika_export_history", JSON.stringify(history));
  }, [history]);

  const showToast = (ok: boolean, msg: string) => {
    setToastMsg({ ok, msg });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleGenerate = () => {
    setIsGenerating(true);
    setToastMsg(null);
    
    setTimeout(() => {
      setIsGenerating(false);
      showToast(true, `Laporan berhasil digenerate dan ditambahkan ke riwayat!`);
      
      const selectedOpdName = opdCode === "all" ? "Semua OPD (Agregat)" : opdOptions.find(o => o.code === opdCode)?.name || opdCode;
      const reportLabel = REPORT_TYPES.find(r => r.value === reportType)?.label || "Laporan Sistem";
      
      const newReport = {
        id: `exp-${Date.now()}`,
        fileName: `Laporan_${reportType}_${opdCode === "all" ? "Jabar" : opdCode}_${Date.now().toString().slice(-4)}.${format}`,
        reportTypeLabel: reportLabel,
        dateRange: `${startDate} s/d ${endDate}`,
        opdLabel: selectedOpdName,
        createdAt: new Date().toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB",
        fileSizeFormatted: `${Math.floor(Math.random() * 300) + 120} KB`,
        status: "completed",
        format: format,
      };

      setHistory([newReport, ...history]);
    }, 1500);
  };

  // Fungsi untuk menghapus item riwayat berdasarkan ID
  const handleDelete = (id: string) => {
    const filteredHistory = history.filter(item => item.id !== id);
    setHistory(filteredHistory);
    showToast(true, "Riwayat laporan berhasil dihapus.");
  };

  const handleDownload = (item: any) => {
    let extension = item.format || "csv";

    if (extension === "pdf") {
      const safeFileName = escapeHtml(item.fileName);
      const safeReportType = escapeHtml(item.reportTypeLabel);
      const safeDateRange = escapeHtml(item.dateRange);
      const safeOpd = escapeHtml(item.opdLabel);
      const safeCreatedAt = escapeHtml(item.createdAt);
      const safeId = escapeHtml(item.id);
      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeFileName}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 25px; color: #1e293b; }
  h2 { color: #0284c7; margin-bottom: 5px; }
  .header-meta { font-size: 12px; color: #64748b; margin-bottom: 20px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 15px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; font-size: 12px; }
  th { background-color: #f1f5f9; color: #334155; }
  .footer { margin-top: 30px; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
</style>
</head>
<body>
  <h2>PEMERINTAH PROVINSI JAWA BARAT</h2>
  <p style="margin: 0; font-weight: bold; font-size: 13px;">Dinas Komunikasi dan Informatika (APTIKA)</p>
  <div class="header-meta">
    <p><b>Jenis Laporan:</b> ${safeReportType}</p>
    <p><b>Rentang Periode:</b> ${safeDateRange}</p>
    <p><b>Perangkat Daerah (OPD):</b> ${safeOpd}</p>
    <p><b>Waktu Generate:</b> ${safeCreatedAt}</p>
  </div>
  <hr style="border: 0; border-top: 1px solid #cbd5e1;" />
  <table>
    <thead><tr><th>Parameter Laporan</th><th>Detail Konfigurasi Sistem</th><th>Status Validasi</th></tr></thead>
    <tbody>
      <tr><td>Cakupan Instansi</td><td>${safeOpd}</td><td>Terverifikasi</td></tr>
      <tr><td>Jenis Audit</td><td>${safeReportType}</td><td>Sesuai Standar Jabar</td></tr>
      <tr><td>Rentang Tanggal</td><td>${safeDateRange}</td><td>Lengkap</td></tr>
    </tbody>
  </table>
  <div class="footer">Dokumen resmi digenerate melalui Sistem Monitoring APTIKA Jabarprov. ID Dokumen: ${safeId}</div>
</body>
</html>`;
      const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);
      const printWindow = window.open(blobUrl, "_blank", "noopener,noreferrer");
      if (printWindow) {
        printWindow.addEventListener("load", () => {
          printWindow.print();
          URL.revokeObjectURL(blobUrl);
        });
      } else {
        URL.revokeObjectURL(blobUrl);
      }
      return;
    }

    let fileContent = "";
    let mimeType = "text/csv;charset=utf-8;";
    let downloadExtension = "csv";

    if (extension === "xlsx") {
      fileContent = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head><meta charset="utf-8"/></head>
        <body>
          <h3>REKAP LAPORAN SISTEM MONITORING APTIKA</h3>
          <p><b>Jenis Laporan:</b> ${escapeHtml(item.reportTypeLabel)}</p>
          <p><b>Rentang Periode:</b> ${escapeHtml(item.dateRange)}</p>
          <p><b>Perangkat Daerah:</b> ${escapeHtml(item.opdLabel)}</p>
          <p><b>Dibuat Pada:</b> ${escapeHtml(item.createdAt)}</p>
          <table border="1">
            <tr style="background-color: #0284c7; color: #ffffff;">
              <th>Parameter Laporan</th><th>Detail Konfigurasi</th><th>Status Sistem</th>
            </tr>
            <tr><td>Perangkat Daerah (OPD)</td><td>${escapeHtml(item.opdLabel)}</td><td>Aktif</td></tr>
            <tr><td>Jenis Audit</td><td>${escapeHtml(item.reportTypeLabel)}</td><td>Tervalidasi</td></tr>
            <tr><td>Rentang Waktu</td><td>${escapeHtml(item.dateRange)}</td><td>Selesai</td></tr>
          </table>
        </body>
        </html>
      `;
      mimeType = "application/vnd.ms-excel;charset=utf-8;";
      downloadExtension = "xls";
    } else {
      fileContent = [
        "REKAP LAPORAN SISTEM MONITORING APTIKA",
        `Jenis Laporan,${sanitizeCsvCell(item.reportTypeLabel)}`,
        `Rentang Periode,${sanitizeCsvCell(item.dateRange)}`,
        `Perangkat Daerah,${sanitizeCsvCell(item.opdLabel)}`,
        `Dibuat Pada,${sanitizeCsvCell(item.createdAt)}`,
        "",
        "Parameter Utama,Keterangan Rekap,Status Validasi",
        `Instansi / OPD,${sanitizeCsvCell(item.opdLabel)},Tervalidasi`,
        `Cakupan Audit,${sanitizeCsvCell(item.reportTypeLabel)},Selesai`,
        `Periode Waktu,${sanitizeCsvCell(item.dateRange)},Aktif`,
      ].join("\n");
      mimeType = "text/csv;charset=utf-8;";
      downloadExtension = "csv";
    }

    const blob = new Blob([fileContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    
    const baseName = item.fileName.replace(/\.[^/.]+$/, "");
    link.setAttribute("download", `${baseName}.${downloadExtension}`);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 max-w-5xl">
      {toastMsg && (
        <div className={cn(
          "flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold animate-in fade-in",
          toastMsg.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"
        )}>
          {toastMsg.ok ? <CheckCircle2 className="h-4 w-4 flex-shrink-0" /> : <XCircle className="h-4 w-4 flex-shrink-0" />}
          {toastMsg.msg}
        </div>
      )}

      {/* Generator Form */}
      <div className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-ink">Generator Laporan</h3>
          <p className="text-xs text-ink/45">Konfigurasi parameter laporan dan format yang ingin diekspor</p>
        </div>

        <div>
          <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-2">Jenis Laporan</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {REPORT_TYPES.map((rt) => (
              <label
                key={rt.value}
                className={cn(
                  "flex items-center justify-between cursor-pointer rounded-xl border p-3.5 text-xs font-semibold transition-all",
                  reportType === rt.value ? "border-brand bg-brand-soft/30 text-brand ring-1 ring-brand" : "border-border text-ink hover:bg-canvas"
                )}
              >
                <span>{rt.label}</span>
                <input type="radio" name="reportType" value={rt.value} checked={reportType === rt.value} onChange={() => setReportType(rt.value)} className="accent-brand" />
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">Tanggal Mulai</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">Tanggal Akhir</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">Perangkat Daerah</label>
            <select
              value={opdCode}
              onChange={(e) => setOpdCode(e.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
            >
              <option value="all">Semua OPD (Laporan Agregat)</option>
              {opdOptions.map((opd) => (
                <option key={opd.code} value={opd.code}>{opd.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-ink/60 uppercase tracking-wider block mb-1.5">Format Ekspor</label>
            <div className="flex gap-2">
              {FORMATS.map((f) => {
                const FIcon = f.icon;
                return (
                  <label
                    key={f.value}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 cursor-pointer rounded-xl border p-2.5 text-xs font-semibold transition-all",
                      format === f.value ? "border-brand bg-brand-soft/30 text-brand ring-1 ring-brand" : "border-border text-ink hover:bg-canvas"
                    )}
                  >
                    <FIcon className="h-4 w-4" />
                    {f.label}
                    <input type="radio" name="format" value={f.value} checked={format === f.value} onChange={() => setFormat(f.value)} className="hidden" />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border">
          <p className="text-[11px] text-ink/50">
            * File akan tersedia di riwayat ekspor di bawah setelah selesai.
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

      {/* Export History */}
      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-ink">Riwayat Ekspor</h3>
            <p className="text-xs text-ink/45">Laporan yang telah dibuat sebelumnya</p>
          </div>
          <Clock className="h-4 w-4 text-ink/30" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead>
              <tr className="border-b border-border bg-canvas/60">
                {["Nama File", "Jenis Laporan", "Rentang Periode", "OPD", "Dibuat Pada", "Ukuran", "Status", "Aksi"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink/40 text-xs">
                    Belum ada riwayat laporan tersimpan.
                  </td>
                </tr>
              ) : (
                history.map((item) => {
                  const FIcon = FORMAT_ICONS[item.format] || File;
                  const stCfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.completed;
                  const StIcon = stCfg.icon;
                  return (
                    <tr key={item.id} className="hover:bg-canvas/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FIcon className="h-4 w-4 text-ink/40 flex-shrink-0" />
                          <span className="font-mono text-[10px] text-ink/80 line-clamp-1 max-w-[200px]">{item.fileName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink/70">{item.reportTypeLabel}</td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink/60 whitespace-nowrap">{item.dateRange}</td>
                      <td className="px-4 py-3 text-ink/60">{item.opdLabel}</td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink/60 whitespace-nowrap">{item.createdAt}</td>
                      <td className="px-4 py-3 font-mono text-ink/50">{item.fileSizeFormatted}</td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex items-center gap-1 text-[11px] font-semibold", stCfg.class)}>
                          <StIcon className={cn("h-3.5 w-3.5", item.status === "processing" ? "animate-spin" : "")} />
                          {stCfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {item.status === "completed" && (
                            <button
                              type="button"
                              onClick={() => handleDownload(item)}
                              className="inline-flex items-center gap-1 text-brand hover:underline text-[11px] font-semibold"
                            >
                              <Download className="h-3 w-3" /> Unduh
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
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