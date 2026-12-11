"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Search,
  Send,
  X,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Incident, IncidentStatus } from "@/lib/types/incident";
import { EmptyState } from "@/components/ui/EmptyState";
import { IncidentScreenshotArchive } from "./IncidentScreenshotArchive";
import { useAuth } from "@/lib/auth-context";
import { useMonitoringData } from "@/lib/monitoring-store";
import { apiFetch } from "@/lib/api-client";
import { getScreenshotArchiveUrl } from "@/lib/screenshot-archive";
import {
  normalizeServiceEventStatus,
  SERVICE_EVENT_STATUS_META,
  type CanonicalServiceEventStatus,
} from "@/lib/status-utils";

const SEVERITY_CONFIG = {
  critical: { label: "Non-Aktif / Kritis", class: "bg-red-100 text-red-700 border-red-200" },
  major: { label: "Peringatan / Lambat", class: "bg-amber-100 text-amber-800 border-amber-200" },
  minor: { label: "Minor", class: "bg-blue-100 text-blue-700 border-blue-200" },
  info: { label: "Informasi", class: "bg-slate-100 text-slate-700 border-slate-200" },
};

type ManagedServiceEvent = Incident & {
  appUrl?: string;
  screenshotArchiveUrl?: string;
  canonicalStatus: CanonicalServiceEventStatus;
};

interface StatusDetailDrawerProps {
  eventItem: ManagedServiceEvent | null;
  onClose: () => void;
  onUpdateStatus: (id: string, newStatus: IncidentStatus, note?: string) => void;
}

function StatusDetailDrawer({ eventItem, onClose, onUpdateStatus }: StatusDetailDrawerProps) {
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

  const sev = SEVERITY_CONFIG[eventItem.severity as keyof typeof SEVERITY_CONFIG] || SEVERITY_CONFIG.info;
  const st = SERVICE_EVENT_STATUS_META[eventItem.canonicalStatus];
  const isRecovered = eventItem.canonicalStatus === "active";
  const canEdit = canEditIncidents(eventItem.opdCode);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim() || !canEdit) return;
    onUpdateStatus(eventItem.id, eventItem.status, noteInput.trim());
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

        <div className="p-6 overflow-y-auto space-y-7 text-xs flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Tingkat Dampak
              </span>
              <span className={cn("inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold", sev.class)}>
                {sev.label}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Status Layanan
              </span>
              <span className={cn("inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold", st.badgeClass)}>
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
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-2">Dampak Layanan</h4>
              <p className="text-slate-600 leading-relaxed bg-slate-50 border border-slate-100 p-3 rounded-lg">
                {eventItem.impact || "Berpotensi mengganggu pelayanan publik."}
              </p>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px] mb-2.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" /> Kronologi & Penanganan
            </h4>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-sm">
              {eventItem.timeline?.map((item, idx) => (
                <div key={idx} className="p-3.5 flex items-start gap-4">
                  <span className="font-mono text-[11px] font-bold text-brand shrink-0 w-[140px] whitespace-nowrap pt-0.5">
                    {item.time}
                  </span>
                  <p className="text-slate-600 text-xs leading-relaxed">{item.note}</p>
                </div>
              ))}
            </div>
          </div>

          <IncidentScreenshotArchive key={eventItem.screenshotArchiveUrl} src={eventItem.screenshotArchiveUrl} />

          {canEdit && !isRecovered && (
            <div className="pt-2">
              <form onSubmit={handleAddNote} className="bg-brand/5 border border-brand/20 p-4 rounded-xl">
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
              : `Ditangani oleh: ${eventItem.assignedTo || "Sistem Otomatis"}`}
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

export function IncidentManagementView() {
  const { canEditIncidents } = useAuth();
  const { statusEvents, applications, isLoading, refreshAll } = useMonitoringData();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | CanonicalServiceEventStatus>("all");
  const [opdFilter, setOpdFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const appMap = useMemo(() => {
    const map = new Map<string, any>();
    applications.forEach((app: any) => map.set(String(app.id), app));
    return map;
  }, [applications]);

  const events = useMemo<ManagedServiceEvent[]>(() => {
    return statusEvents.map((ev: any) => {
      const appId = String(ev.applicationId ?? ev.application?.id ?? ev.appId ?? "");
      const matchedApp = appMap.get(appId) || ev.application;

      const safeAppName = matchedApp?.name || ev.appName || ev.name || `Aplikasi ID #${appId || ev.id}`;
      const safeOpdName = matchedApp?.department?.name || ev.opdName || "Pemerintah Provinsi Jawa Barat";
      const safeOpdCode = matchedApp?.department?.code || ev.opdCode || "JBR";
      const appUrl = matchedApp?.url || ev.application?.url || undefined;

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
      if (!["critical", "major", "minor", "info"].includes(sev)) sev = "critical";

      const canonicalStatus = normalizeServiceEventStatus(ev.status);
      const mappedStatus: IncidentStatus =
        canonicalStatus === "active"
          ? "resolved"
          : canonicalStatus === "maintenance"
            ? "suppressed"
            : "open";

      return {
        id: String(ev.id),
        ticketNumber: ev.ticketNumber || `EVT-2026-${String(ev.id).padStart(4, "0")}`,
        title: ev.title || safeAppName,
        appName: safeAppName,
        appUrl,
        opdName: safeOpdName,
        opdCode: safeOpdCode,
        severity: sev as any,
        status: mappedStatus,
        canonicalStatus,
        startedAt: formattedDate,
        duration:
          ev.duration ||
          (canonicalStatus === "active"
            ? "Pulih"
            : canonicalStatus === "maintenance"
              ? "Pemeliharaan"
              : "Sedang Berlangsung"),
        description: ev.cause || ev.description || `Status Non-Aktif terdeteksi pada layanan ${safeAppName}.`,
        rootCause: ev.rootCause || undefined,
        assignedTo: ev.assignedTo || "-",
        impact: ev.impact || "Berpotensi mengganggu pelayanan publik.",
        timeline:
          Array.isArray(ev.timeline) && ev.timeline.length > 0
            ? ev.timeline
            : [{ time: formattedDate, note: "Status Non-Aktif dicatat oleh sistem monitoring." }],
        screenshotArchiveUrl:
          ev.screenshotUrl || matchedApp?.latestScreenshotUrl || getScreenshotArchiveUrl(matchedApp),
      };
    });
  }, [statusEvents, appMap]);

  const opdOptions = useMemo(() => {
    const map = new Map<string, string>();
    applications.forEach((a: any) => {
      if (a?.department?.code) {
        map.set(String(a.department.code).toLowerCase(), a.department.name || a.department.code);
      }
    });
    events.forEach((e) => {
      if (e.opdCode) {
        const key = e.opdCode.toLowerCase();
        if (!map.has(key)) map.set(key, e.opdName);
      }
    });
    return [...map.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [applications, events]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (statusFilter !== "all" && ev.canonicalStatus !== statusFilter) return false;
      if (opdFilter !== "all" && ev.opdCode.toLowerCase() !== opdFilter.toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !ev.appName.toLowerCase().includes(q) &&
          !ev.ticketNumber.toLowerCase().includes(q) &&
          !ev.opdName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [events, statusFilter, opdFilter, searchQuery]);

  const handleUpdateStatus = useCallback(
    async (id: string, newStatus: IncidentStatus, note?: string) => {
      try {
        await apiFetch(`/api/incidents/${id}/status`, {
          method: "PUT",
          body: JSON.stringify({ status: newStatus, note }),
        });
        await refreshAll();
      } catch (e: any) {
        alert(e?.message || "Gagal menyinkronkan perubahan status ke server.");
      }
    },
    [refreshAll]
  );

  const inactiveCount = events.filter((i) => i.canonicalStatus === "inactive").length;
  const activeCount = events.filter((i) => i.canonicalStatus === "active").length;
  const maintenanceCount = events.filter((i) => i.canonicalStatus === "maintenance").length;

  const STATUS_TABS: Array<{ k: "all" | CanonicalServiceEventStatus; l: string; count: number }> = [
    { k: "all", l: "Semua Status", count: events.length },
    { k: "inactive", l: "Non-Aktif", count: inactiveCount },
    { k: "active", l: "Aktif (Pulih)", count: activeCount },
    { k: "maintenance", l: "Pemeliharaan", count: maintenanceCount },
  ];

  return (
    <div className="space-y-4 w-full pb-10">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari aplikasi, kode, OPD..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-xs text-slate-700 placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-1 focus:ring-brand outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-2 p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200 transition-colors"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative min-w-[220px]">
            <Filter className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <select
              value={opdFilter}
              onChange={(e) => setOpdFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-700 focus:border-brand focus:bg-white focus:ring-1 focus:ring-brand outline-none appearance-none cursor-pointer transition-all"
            >
              <option value="all">Semua Perangkat Daerah ({opdOptions.length})</option>
              {opdOptions.map((opd) => (
                <option key={opd.code} value={opd.code}>
                  {opd.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 w-fit shrink-0 gap-1 overflow-x-auto">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all flex items-center gap-2 whitespace-nowrap",
                statusFilter === tab.k
                  ? "bg-white text-brand shadow-sm border border-slate-200/60"
                  : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
              )}
            >
              {tab.l}
              <span
                className={cn(
                  "text-[10px] font-mono rounded-full px-1.5 py-0.5",
                  statusFilter === tab.k ? "bg-brand/10 text-brand" : "bg-slate-200 text-slate-500"
                )}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {isLoading && events.length === 0 ? (
        <div className="flex flex-col justify-center items-center py-16 bg-white rounded-xl border border-slate-200 text-slate-500 gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
          <span className="text-xs font-medium">Memuat data status Aktif & Non-Aktif real-time...</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada catatan status ditemukan"
          description="Ubah filter status atau kata kunci pencarian untuk melihat riwayat layanan."
          icon={AlertTriangle}
        />
      ) : (
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden w-full">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/95">
                <tr>
                  {["Aplikasi / Kode", "Perangkat Daerah", "Kategori", "Status", "Waktu Mulai", "Durasi", "Aksi"].map(
                    (h) => (
                      <th
                        key={h}
                        className={cn(
                          "px-5 py-3.5 font-bold uppercase tracking-wider text-[10px] text-slate-500",
                          h === "Aksi" ? "text-right" : ""
                        )}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((ev) => {
                  const sev = SEVERITY_CONFIG[ev.severity as keyof typeof SEVERITY_CONFIG] || SEVERITY_CONFIG.info;
                  const st = SERVICE_EVENT_STATUS_META[ev.canonicalStatus];
                  const canEdit = canEditIncidents(ev.opdCode);

                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/60 transition-colors group">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-800 line-clamp-2" title={ev.appName}>
                          {ev.appName}
                        </p>
                        <p className="font-mono text-[10px] font-medium text-brand mt-0.5">{ev.ticketNumber}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        <p className="line-clamp-2 font-medium" title={ev.opdName}>
                          {ev.opdName.replace(/Dinas |Badan /, "")}
                        </p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold shadow-sm", sev.class)}>
                          {sev.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold shadow-sm", st.badgeClass)}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono font-medium text-[11px] text-slate-600 whitespace-nowrap">
                        {ev.startedAt}
                      </td>
                      <td className="px-5 py-3 font-medium text-[11px] text-slate-600 whitespace-nowrap">
                        {ev.duration?.replace(" (Selesai)", "")}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-85 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => setSelectedEventId(ev.id)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 shadow-sm"
                          >
                            <Eye className="w-3.5 h-3.5" /> Detail
                          </button>
                          {canEdit && ev.canonicalStatus !== "active" && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(ev.id, "resolved")}
                              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 shadow-sm"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Aktif
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-[11px] font-medium text-slate-500 bg-slate-50/50">
            <span>
              Menampilkan {filtered.length} dari total {events.length} catatan status layanan
            </span>
            <span>Sistem Monitoring Terpadu — Diskominfo Jawa Barat</span>
          </div>
        </div>
      )}

      <StatusDetailDrawer
        eventItem={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
}
