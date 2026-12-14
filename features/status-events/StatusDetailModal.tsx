"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, Send, X } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { useAuth } from "@/shared/lib/auth-context";
import { ScreenshotPreview } from "@/shared/components/ui/ScreenshotPreview";
import { SERVICE_EVENT_STATUS_META } from "./status-utils";
import type { ApiEventStatus, ServiceStatusEvent, StatusEventSeverity } from "./types";

export const SEVERITY_CONFIG: Record<StatusEventSeverity, { label: string; badgeClass: string }> = {
  critical: { label: "Non-Aktif / Kritis", badgeClass: "bg-red-100 text-red-700 border-red-200" },
  major: {
    label: "Peringatan / Lambat",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  minor: { label: "Minor", badgeClass: "bg-blue-100 text-blue-700 border-blue-200" },
  info: { label: "Informasi", badgeClass: "bg-slate-100 text-slate-700 border-slate-200" },
};

interface StatusDetailModalProps {
  eventItem: ServiceStatusEvent | null;
  onClose: () => void;
  onUpdateStatus: (id: string, newStatus: ApiEventStatus, note?: string) => void;
}

export function StatusDetailModal({
  eventItem,
  onClose,
  onUpdateStatus,
}: StatusDetailModalProps) {
  const { canEditIncidents } = useAuth();
  const [noteInput, setNoteInput] = useState("");

  useEffect(() => {
    if (!eventItem) return;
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
  }, [eventItem, onClose]);

  if (!eventItem) return null;

  const sev = SEVERITY_CONFIG[eventItem.severity] || SEVERITY_CONFIG.info;
  const st = SERVICE_EVENT_STATUS_META[eventItem.canonicalStatus];
  const isRecovered = eventItem.canonicalStatus === "active";
  const canEdit = canEditIncidents(eventItem.opdCode);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || !canEdit) return;
    onUpdateStatus(eventItem.id, eventItem.apiStatus, noteInput.trim());
    setNoteInput("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm transition-all"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-start justify-between border-b border-border px-6 py-4 bg-slate-50/80">
          <div className="pr-4">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="font-mono text-xs font-bold text-brand bg-brand/10 px-2 py-0.5 rounded-md">
                {eventItem.ticketNumber}
              </span>
              <span className="text-ink/30">•</span>
              <span className="text-xs font-semibold text-ink/60">{eventItem.opdName}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <h3 className="text-base font-bold text-ink line-clamp-1">{eventItem.appName}</h3>
              {eventItem.appUrl && (
                <a
                  href={eventItem.appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 hover:bg-blue-100 hover:text-blue-700 px-2.5 py-1 rounded-full transition-colors w-fit"
                  title="Buka Website di Tab Baru"
                >
                  Buka Web <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-ink/40 hover:text-ink hover:bg-slate-200 rounded-lg transition shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Tingkat Dampak
              </span>
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold",
                  sev.badgeClass
                )}
              >
                {sev.label}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Status Layanan
              </span>
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold",
                  st.badgeClass
                )}
              >
                {st.label}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Waktu Mulai
              </span>
              <span className="font-mono font-medium text-slate-700 mt-1 inline-block whitespace-nowrap">
                {eventItem.startedAt}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Durasi Status
              </span>
              <span className="font-mono font-medium text-slate-700 mt-1 inline-block whitespace-nowrap">
                {eventItem.duration}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-2 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-slate-400" /> Deskripsi Status Layanan
              </h4>
              <p className="text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 p-3 rounded-lg">
                {eventItem.description}
              </p>
            </div>

            {eventItem.rootCause && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5">
                <span className="font-bold uppercase tracking-wider text-[10px] text-amber-700 block mb-1.5">
                  Dugaan Penyebab
                </span>
                <p className="text-xs leading-relaxed text-amber-900">{eventItem.rootCause}</p>
              </div>
            )}

            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-2">
                Dampak Layanan
              </h4>
              <p className="text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 p-3 rounded-lg">
                {eventItem.impact}
              </p>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-2.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" /> Kronologi & Penanganan
            </h4>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-sm">
              {eventItem.timeline.map((item, idx) => (
                <div key={idx} className="p-3.5 flex items-start gap-4">
                  <span className="font-mono text-[11px] font-bold text-brand shrink-0 w-[140px] whitespace-nowrap pt-0.5">
                    {item.time}
                  </span>
                  <p className="text-slate-600 text-xs leading-relaxed">{item.note}</p>
                </div>
              ))}
            </div>
          </div>

          <ScreenshotPreview src={eventItem.screenshotUrl} />

          {canEdit && !isRecovered && (
            <div className="pt-2">
              <form
                onSubmit={handleAddNote}
                className="bg-brand/5 border border-brand/20 p-4 rounded-xl"
              >
                <label className="block font-bold text-brand uppercase tracking-wider text-[10px] mb-2">
                  Tambahkan Catatan / Update Teknis:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Contoh: Tim jaringan sedang melakukan pemulihan..."
                    className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand bg-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-brand text-white font-bold rounded-lg hover:bg-brand/90 transition shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" /> Kirim
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 px-6 py-4 bg-slate-50 flex items-center justify-between flex-shrink-0">
          <span className="text-[11px] font-medium text-slate-500">
            {isRecovered
              ? "Layanan telah kembali Aktif (Pulih)."
              : canEdit
                ? "Anda memiliki hak akses memperbarui status."
                : "Mode hanya-baca."}
          </span>
          <div className="flex items-center gap-2.5">
            {canEdit && !isRecovered && (
              <button
                type="button"
                onClick={() => onUpdateStatus(eventItem.id, "resolved")}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition text-xs shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" /> Tandai Aktif (Pulih)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-white border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-100 transition text-xs shadow-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
