"use client";

import { useEffect, useState } from "react";
import { X, CheckCircle2, Send } from "lucide-react";
import { IncidentScreenshotArchive } from "@/components/incidents/IncidentScreenshotArchive";
import { type IncidentItem, type IncidentStatus } from "@/lib/dashboard-data";
import { useAuth } from "@/lib/auth-context";
import { normalizeServiceEventStatus, SERVICE_EVENT_STATUS_META } from "@/lib/status-utils";
import { cn } from "@/lib/utils";

interface IncidentDetailModalProps {
  incident: IncidentItem | null;
  screenshotArchiveUrl?: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdateStatus: (id: string, newStatus: IncidentStatus, note?: string) => void;
}

export function IncidentDetailModal({
  incident,
  screenshotArchiveUrl,
  isOpen,
  onClose,
  onUpdateStatus,
}: IncidentDetailModalProps) {
  const { canEditIncidents } = useAuth();
  const [noteInput, setNoteInput] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !incident) return null;

  const canonical = normalizeServiceEventStatus(incident.status);
  const badge = SERVICE_EVENT_STATUS_META[canonical];
  const isRecovered = canonical === "active";
  const canEdit = canEditIncidents(incident.opdCode);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || !canEdit) return;
    onUpdateStatus(incident.id, incident.status, noteInput.trim());
    setNoteInput("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-canvas">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-brand">{incident.ticketNumber}</span>
              <span className="text-ink/30">•</span>
              <span className="text-xs font-semibold text-ink/70">{incident.opdName}</span>
            </div>
            <h3 className="text-lg font-bold text-ink mt-0.5">{incident.appName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-ink/40 hover:text-ink hover:bg-border/60 rounded-lg transition"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Konten Modal */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs">
          {/* Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-canvas p-3.5 rounded-xl border border-border">
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase block">Tingkat Keparahan</span>
              <span className="font-semibold text-ink capitalize mt-0.5 block">{incident.severity}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase block">Waktu Terdeteksi</span>
              <span className="font-mono text-ink mt-0.5 block">{incident.startedAt}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase block">Durasi</span>
              <span className="font-mono text-ink mt-0.5 block">{incident.duration}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase block">Status Layanan</span>
              <span className={cn("font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border text-[10px]", badge.badgeClass)}>
                {badge.label}
              </span>
            </div>
          </div>

          {/* Keterangan */}
          {incident.description && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-ink uppercase tracking-wider text-[10px]">Detail Status Layanan</h4>
              <p className="rounded-xl border border-border bg-canvas/40 p-3 text-ink/80 leading-relaxed">
                {incident.description}
              </p>
            </div>
          )}

          {/* Kronologi */}
          <div className="space-y-2">
            <h4 className="font-bold text-ink uppercase tracking-wider text-[10px]">Kronologi & Catatan Penanganan</h4>
            <div className="border border-border rounded-xl divide-y divide-border/60 bg-canvas/40">
              {incident.timeline.map((item, idx) => (
                <div key={idx} className="p-3 flex items-start gap-3">
                  <span className="font-mono text-[11px] font-bold text-brand shrink-0 w-24">{item.time}</span>
                  <p className="text-ink/80 text-xs">{item.note}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Tangkapan Layar Terakhir */}
          <div className="pt-2 border-t border-border">
            <IncidentScreenshotArchive key={screenshotArchiveUrl} src={screenshotArchiveUrl} />
          </div>

          {/* Form Tambah Catatan (hanya untuk user yang memiliki hak akses) */}
          {canEdit && !isRecovered && (
            <form onSubmit={handleAddNote} className="pt-2">
              <label className="block font-bold text-ink uppercase tracking-wider text-[10px] mb-1.5">
                Tambahkan Update / Catatan Teknis:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Contoh: Tim server sedang melakukan pemulihan layanan..."
                  className="flex-1 rounded-lg border border-border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand text-white font-semibold rounded-lg hover:bg-brand/90 transition"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-6 py-3 bg-canvas flex items-center justify-between">
          <span className="text-[11px] text-ink/50">
            {isRecovered
              ? "Layanan telah kembali Aktif."
              : canEdit
                ? "Anda memiliki hak akses memperbarui status."
                : "Mode hanya-baca."}
          </span>
          <div className="flex items-center gap-2">
            {canEdit && !isRecovered && (
              <button
                type="button"
                onClick={() => onUpdateStatus(incident.id, "resolved")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 transition"
              >
                <CheckCircle2 className="w-4 h-4" /> Tandai Aktif (Pulih)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-ink text-white font-semibold rounded-lg hover:bg-ink/90 transition"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
