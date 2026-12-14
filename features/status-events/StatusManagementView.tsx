"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Filter, Loader2, Search, X } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import {
  SERVICE_EVENT_STATUS_META,
  type CanonicalServiceEventStatus,
} from "./status-utils";
import { mapRawStatusEvent } from "./mapper";
import { updateServiceEventStatus } from "./api";
import { SEVERITY_CONFIG, StatusDetailModal } from "./StatusDetailModal";
import type { ApiEventStatus } from "./types";

export function StatusManagementView() {
  const { canEditIncidents } = useAuth();
  const { statusEvents, applications, departments, isLoading, refreshAll } = useMonitoringData();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | CanonicalServiceEventStatus>("all");
  const [opdFilter, setOpdFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const appMap = useMemo(() => {
    const map = new Map<string, any>();
    applications.forEach((app: any) => map.set(String(app.id), app));
    return map;
  }, [applications]);

  const events = useMemo(
    () => statusEvents.map((ev: any) => mapRawStatusEvent(ev, appMap)),
    [statusEvents, appMap]
  );

  const opdOptions = useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => map.set(d.code.toLowerCase(), d.name));
    events.forEach((e) => {
      if (e.opdCode) {
        const key = e.opdCode.toLowerCase();
        if (!map.has(key)) map.set(key, e.opdName);
      }
    });
    return [...map.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [departments, events]);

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
    async (id: string, newStatus: ApiEventStatus, note?: string) => {
      try {
        await updateServiceEventStatus(id, { status: newStatus, note });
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
                  statusFilter === tab.k
                    ? "bg-brand/10 text-brand"
                    : "bg-slate-200 text-slate-500"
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
          <span className="text-xs font-medium">
            Memuat data status Aktif & Non-Aktif real-time...
          </span>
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
                  {[
                    "Aplikasi / Kode",
                    "Perangkat Daerah",
                    "Kategori",
                    "Status",
                    "Waktu Mulai",
                    "Durasi",
                    "Aksi",
                  ].map((h) => (
                    <th
                      key={h}
                      className={cn(
                        "px-5 py-3.5 font-bold uppercase tracking-wider text-[10px] text-slate-500",
                        h === "Aksi" ? "text-right" : ""
                      )}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((ev) => {
                  const sev = SEVERITY_CONFIG[ev.severity] || SEVERITY_CONFIG.info;
                  const st = SERVICE_EVENT_STATUS_META[ev.canonicalStatus];
                  const canEdit = canEditIncidents(ev.opdCode);

                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/60 transition-colors group">
                      <td className="px-5 py-3">
                        <p className="font-bold text-slate-800 line-clamp-2" title={ev.appName}>
                          {ev.appName}
                        </p>
                        <p className="font-mono text-[10px] font-medium text-brand mt-0.5">
                          {ev.ticketNumber}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        <p className="line-clamp-2 font-medium" title={ev.opdName}>
                          {ev.opdName.replace(/Dinas |Badan /, "")}
                        </p>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold shadow-sm",
                            sev.badgeClass
                          )}
                        >
                          {sev.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold shadow-sm",
                            st.badgeClass
                          )}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono font-medium text-[11px] text-slate-600 whitespace-nowrap">
                        {ev.startedAt}
                      </td>
                      <td className="px-5 py-3 font-medium text-[11px] text-slate-600 whitespace-nowrap">
                        {ev.duration.replace(" (Selesai)", "")}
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

      <StatusDetailModal
        eventItem={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
}
