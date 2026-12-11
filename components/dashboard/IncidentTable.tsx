"use client";

import { useState, useMemo } from "react";
import { Eye } from "lucide-react";

import { apiFetch } from "@/lib/api-client";
import { useMonitoringData } from "@/lib/monitoring-store";
import {
  type IncidentItem,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/dashboard-data";
import {
  normalizeServiceEventStatus,
  SERVICE_EVENT_STATUS_META,
  type CanonicalServiceEventStatus,
} from "@/lib/status-utils";
import { getScreenshotArchiveUrl, type ScreenshotArchiveApplication } from "@/lib/screenshot-archive";
import { cn } from "@/lib/utils";
import { IncidentDetailModal } from "./IncidentDetailModal";

function AppIcon({ name }: { name: string }) {
  const safeName = name || "NA";
  const colors = ["bg-blue-500", "bg-red-500", "bg-emerald-500", "bg-purple-500", "bg-amber-500", "bg-indigo-500"];
  const color = colors[safeName.charCodeAt(0) % colors.length] || colors[0];
  return (
    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white", color)}>
      {safeName.slice(0, 2).toUpperCase()}
    </span>
  );
}

type LiveStatusEvent = IncidentItem & {
  applicationId?: string;
  screenshotArchiveUrl?: string;
  canonicalStatus: CanonicalServiceEventStatus;
};

type CatalogApplication = ScreenshotArchiveApplication & {
  id: string | number;
  latestScreenshotUrl?: string | null;
};

function useLiveStatusEvents() {
  const { statusEvents, refreshAll } = useMonitoringData();

  const events = useMemo<LiveStatusEvent[]>(() => {
    return statusEvents.map((ev: any) => {
      const safeAppName = ev.application?.name || ev.appName || ev.name || `Aplikasi ID #${ev.applicationId || ev.id}`;
      const safeOpdName = ev.application?.department?.name || ev.opdName || "Pemerintah Provinsi Jawa Barat";
      const safeOpdCode = ev.application?.department?.code || ev.opdCode || "JBR";

      const rawDate = ev.createdAt || ev.startedAt || new Date().toISOString();
      const formattedDate =
        new Date(rawDate).toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }) + " WIB";

      let sev = ev.severity ? String(ev.severity).toLowerCase() : "critical";
      if (!["critical", "major", "minor", "info"].includes(sev)) {
        sev = "critical";
      }

      const canonicalStatus = normalizeServiceEventStatus(ev.status);
      const mappedStatus: IncidentStatus = canonicalStatus === "active" ? "resolved" : "open";

      const applicationId = ev.applicationId ?? ev.application?.id ?? ev.appId;
      return {
        id: String(ev.id),
        ticketNumber: ev.ticketNumber || `EVT-2026-${String(ev.id).padStart(4, "0")}`,
        title: ev.title || safeAppName,
        appName: safeAppName,
        opdName: safeOpdName,
        opdCode: safeOpdCode,
        severity: sev as IncidentSeverity,
        status: mappedStatus,
        canonicalStatus,
        startedAt: formattedDate,
        duration:
          ev.duration ||
          (canonicalStatus === "active" ? "Pulih" : canonicalStatus === "maintenance" ? "Pemeliharaan" : "Berlangsung"),
        description: ev.cause || ev.description || `Perubahan status Non-Aktif terdeteksi pada ${safeAppName}.`,
        assignedTo: ev.assignedTo || "-",
        impact: ev.impact || "Berpotensi mengganggu pelayanan publik.",
        timeline:
          Array.isArray(ev.timeline) && ev.timeline.length > 0
            ? ev.timeline
            : [{ time: formattedDate, note: "Status Non-Aktif dicatat oleh sistem monitoring." }],
        applicationId: applicationId == null ? undefined : String(applicationId),
        screenshotArchiveUrl: ev.screenshotUrl || getScreenshotArchiveUrl(ev.application),
      };
    });
  }, [statusEvents]);

  return {
    events,
    refresh: () => {
      refreshAll();
    },
  };
}

interface DashboardIncidentProps {
  limit?: number;
  applications: CatalogApplication[];
  onViewAll?: () => void;
}

export function DashboardIncidentList({ limit = 5, applications, onViewAll }: DashboardIncidentProps) {
  const { events, refresh } = useLiveStatusEvents();
  const [selectedEvent, setSelectedEvent] = useState<LiveStatusEvent | null>(null);
  const [isModalOpen, setModalOpen] = useState(false);

  const displayed = events.slice(0, limit);
  const selectedApplication = applications.find((app) => String(app.id) === selectedEvent?.applicationId);
  const screenshotArchiveUrl =
    selectedEvent?.screenshotArchiveUrl ||
    selectedApplication?.latestScreenshotUrl ||
    getScreenshotArchiveUrl(selectedApplication);

  const handleUpdateStatus = async (id: string, newStatus: IncidentStatus, note?: string) => {
    try {
      await apiFetch(`/api/incidents/${id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: newStatus, note }),
      });
      refresh();
      setModalOpen(false);
    } catch (error: any) {
      alert(error.message || "Terjadi kesalahan sistem.");
    }
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-white shadow-sm">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Status Layanan Non-Aktif Terbaru</h2>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-y border-border bg-canvas/60">
              <th className="px-4 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Aplikasi</th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Perangkat Daerah</th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Status</th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Waktu</th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">Durasi</th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-ink/50 font-medium">
                  Semua layanan beroperasi Aktif. Tidak ada status Non-Aktif yang tercatat.
                </td>
              </tr>
            ) : (
              displayed.map((ev) => {
                const statusBadge = SERVICE_EVENT_STATUS_META[ev.canonicalStatus];
                return (
                  <tr key={ev.id} className="transition-colors hover:bg-canvas/40 group">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <AppIcon name={ev.appName} />
                        <span className="font-medium text-ink line-clamp-1 max-w-[160px]">{ev.appName}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-ink/65 max-w-[120px]">
                      <span className="line-clamp-1">{ev.opdName.replace(/Dinas |Badan /, "")}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold", statusBadge.badgeClass)}>
                        {statusBadge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink/60 whitespace-nowrap">
                      {ev.startedAt.split(",")[1]?.trim() || ev.startedAt}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-ink/60 whitespace-nowrap">
                      {ev.duration.replace(" (Selesai)", "")}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEvent(ev);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-ink/70 hover:bg-canvas hover:text-ink"
                      >
                        <Eye className="h-3 w-3" />
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-border px-4 py-2.5">
        <button
          type="button"
          onClick={onViewAll}
          className="text-xs font-semibold text-brand hover:underline"
        >
          Lihat Semua Status Aktif & Non-Aktif →
        </button>
      </div>

      <IncidentDetailModal
        incident={selectedEvent}
        screenshotArchiveUrl={screenshotArchiveUrl}
        isOpen={isModalOpen}
        onClose={() => setModalOpen(false)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
}
