"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Send,
  X,
} from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { useAuth } from "@/shared/lib/auth-context";
import { ScreenshotPreview } from "@/shared/components/ui/ScreenshotPreview";
import {
  extractDomainLabel,
  getOpdMonogram,
  SERVICE_EVENT_STATUS_META,
} from "./status-utils";
import type { ApiEventStatus, ServiceStatusEvent, StatusEventSeverity } from "./types";

const SEVERITY_LABEL: Record<StatusEventSeverity, string> = {
  critical: "Kritis / Tidak Dapat Diakses",
  major: "Peringatan / Respon Lambat",
  minor: "Minor",
  info: "Informasi",
};

export interface StatusInspectorPanelProps {
  eventItem: ServiceStatusEvent;
  onUpdateStatus: (id: string, newStatus: ApiEventStatus, note?: string) => void | Promise<void>;
  onRecheck?: () => void | Promise<void>;
  onClose?: () => void;
  compact?: boolean;
}

export function StatusInspectorPanel({
  eventItem,
  onUpdateStatus,
  onRecheck,
  onClose,
  compact = false,
}: StatusInspectorPanelProps) {
  const { canEditIncidents } = useAuth();
  const [noteInput, setNoteInput] = useState("");
  const [isRechecking, setIsRechecking] = useState(false);

  useEffect(() => {
    setNoteInput("");
  }, [eventItem.id]);

  const st = SERVICE_EVENT_STATUS_META[eventItem.canonicalStatus];
  const isRecovered = eventItem.canonicalStatus === "active";
  const canEdit = canEditIncidents(eventItem.opdCode);
  const monogram = getOpdMonogram(eventItem.opdName || eventItem.appName);
  const domain = extractDomainLabel(eventItem.appUrl);

  const slaFillPct =
    eventItem.canonicalStatus === "active"
      ? 100
      : eventItem.canonicalStatus === "maintenance"
        ? 62
        : eventItem.severity === "major"
          ? 45
          : 22;

  const slaFillClass =
    eventItem.canonicalStatus === "active"
      ? "bg-status-online"
      : eventItem.canonicalStatus === "maintenance"
        ? "bg-brand"
        : eventItem.severity === "major"
          ? "bg-status-warning"
          : "bg-status-offline";

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || !canEdit) return;
    onUpdateStatus(eventItem.id, eventItem.apiStatus, noteInput.trim());
    setNoteInput("");
  };

  const handleRecheck = async () => {
    if (!onRecheck || isRechecking) return;
    setIsRechecking(true);
    try {
      await onRecheck();
    } finally {
      setIsRechecking(false);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[18px] border border-hairline bg-surface-muted/60 dark:bg-surface-subtle",
        compact ? "p-4" : "p-5"
      )}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold tracking-tight",
              monogram.toneClass
            )}
            aria-hidden="true"
          >
            {monogram.initials}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-ink" title={eventItem.appName}>
              {eventItem.appName}
            </h3>
            <p className="truncate text-xs text-ink-muted" title={eventItem.opdName}>
              {domain ? `${domain} · ` : ""}
              {eventItem.opdName}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex flex-col items-end gap-1">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                st.badgeClass
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", st.dotClass)} aria-hidden="true" />
              {st.label}
            </span>
            <span className="font-mono text-[10px] font-medium text-ink-muted tabular-nums">
              {eventItem.ticketNumber}
            </span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              aria-label="Tutup panel inspeksi"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Browser-Chrome Screenshot Frame */}
      <div className="overflow-hidden rounded-[16px] border border-subtle bg-[#0E1117] shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#151923] px-3.5 py-2">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]/85" />
          </div>
          <span className="min-w-0 flex-1 truncate rounded-full bg-white/5 px-2.5 py-0.5 text-center font-mono text-[10px] text-white/75">
            {eventItem.appUrl || domain || eventItem.ticketNumber}
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-white/55 tabular-nums">
            {eventItem.startedAt}
          </span>
        </div>
        <div className="p-2.5">
          <ScreenshotPreview
            src={eventItem.screenshotUrl}
            alt={`Tangkapan layar ${eventItem.appName}`}
            compact
          />
        </div>
      </div>

      {/* Diagonal-Hatched Status Stage Track */}
      <div className="rounded-[16px] border border-hairline bg-surface p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink">
            {SEVERITY_LABEL[eventItem.severity] || SEVERITY_LABEL.info}
          </span>
          <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
            <span>Tahap: {st.label} · Durasi:</span>
            <span className="font-semibold text-ink">
              {eventItem.duration.replace(" (Selesai)", "")}
            </span>
          </div>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full border border-hairline bg-hatched-pattern"
          role="progressbar"
          aria-valuenow={slaFillPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tahap status pemulihan layanan"
        >
          <div
            className={cn("h-full rounded-full transition-all duration-300", slaFillClass)}
            style={{ width: `${slaFillPct}%` }}
          />
        </div>
        <div className="space-y-1.5 pt-1 text-xs leading-relaxed text-ink-secondary">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>{eventItem.description}</span>
          </p>
          {eventItem.rootCause && (
            <p className="rounded-xl border border-subtle bg-surface-muted px-3 py-2 text-[11px] text-ink-secondary">
              <span className="font-semibold text-ink">Dugaan Penyebab: </span>
              {eventItem.rootCause}
            </p>
          )}
          <p className="text-[11px] text-ink-muted">
            <span className="font-semibold text-ink-secondary">Dampak: </span>
            {eventItem.impact}
          </p>
        </div>
      </div>

      {/* Flat Chronology Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Kronologi Pemeriksaan
          </h4>
          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
            {eventItem.timeline.length} entri
          </span>
        </div>
        <div className="overflow-hidden rounded-[14px] border border-hairline bg-surface">
          <div className="grid grid-cols-[128px_1fr] border-b border-hairline bg-surface-muted/60 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Waktu (WIB)</span>
            <span>Catatan Pemeriksaan</span>
          </div>
          <div className="divide-y divide-hairline">
            {eventItem.timeline.map((item, idx) => (
              <div
                key={`${item.time}-${idx}`}
                className="grid grid-cols-[128px_1fr] items-start gap-2 px-3.5 py-2.5 text-xs"
              >
                <span className="whitespace-nowrap font-mono text-[11px] font-medium text-brand tabular-nums">
                  {item.time}
                </span>
                <p className="min-w-0 leading-relaxed text-ink-secondary">{item.note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Operator Note Input (RBAC-gated) */}
      {canEdit && !isRecovered && (
        <form
          onSubmit={handleAddNote}
          className="rounded-[16px] border border-subtle bg-surface p-3 space-y-2"
        >
          <label
            htmlFor={`note-${eventItem.id}`}
            className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
          >
            Tambahkan Catatan Teknis
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`note-${eventItem.id}`}
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Contoh: Tim jaringan sedang memulihkan layanan..."
              className="min-w-0 flex-1 rounded-full border border-subtle bg-surface-muted px-3.5 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Kirim
            </button>
          </div>
        </form>
      )}

      {/* Bottom Tactile Pill Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-hairline pt-3">
        <span className="text-[11px] text-ink-muted">
          {isRecovered
            ? "Layanan kembali Aktif (Pulih)."
            : canEdit
              ? "Hak akses operator aktif."
              : "Mode hanya-baca."}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && !isRecovered && (
            <button
              type="button"
              onClick={() => onUpdateStatus(eventItem.id, "resolved")}
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:bg-brand"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Tandai Aktif Pulih
            </button>
          )}
          {onRecheck && (
            <button
              type="button"
              onClick={handleRecheck}
              disabled={isRechecking}
              className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isRechecking && "animate-spin")}
                aria-hidden="true"
              />
              Cek Ulang
            </button>
          )}
          {eventItem.appUrl && (
            <a
              href={eventItem.appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-3.5 py-2 text-xs font-semibold text-brand transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              Buka URL
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
