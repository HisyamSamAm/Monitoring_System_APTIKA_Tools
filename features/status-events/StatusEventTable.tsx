"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";

import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";
import { SERVICE_EVENT_STATUS_META } from "./status-utils";
import { mapRawStatusEvent } from "./mapper";
import { updateServiceEventStatus } from "./api";
import { StatusDetailModal } from "./StatusDetailModal";
import type { ApiEventStatus } from "./types";

function AppIcon({ name }: { name: string }) {
  const safeName = name || "NA";
  const colors = [
    "bg-blue-500",
    "bg-red-500",
    "bg-emerald-500",
    "bg-purple-500",
    "bg-amber-500",
    "bg-indigo-500",
  ];
  const color = colors[safeName.charCodeAt(0) % colors.length] || colors[0];
  return (
    <span
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white",
        color
      )}
    >
      {safeName.slice(0, 2).toUpperCase()}
    </span>
  );
}

interface StatusEventTableProps {
  limit?: number;
}

export function StatusEventTable({ limit = 5 }: StatusEventTableProps) {
  const { statusEvents, applications, refreshAll } = useMonitoringData();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const appLookup = useMemo(() => {
    const map = new Map<string, any>();
    applications.forEach((app: any) => map.set(String(app.id), app));
    return map;
  }, [applications]);

  const events = useMemo(
    () => statusEvents.map((ev: any) => mapRawStatusEvent(ev, appLookup)),
    [statusEvents, appLookup]
  );

  const displayed = events.slice(0, limit);
  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const handleUpdateStatus = async (id: string, newStatus: ApiEventStatus, note?: string) => {
    try {
      await updateServiceEventStatus(id, { status: newStatus, note });
      await refreshAll();
      setSelectedEventId(null);
    } catch (error: any) {
      alert(error?.message || "Terjadi kesalahan sistem.");
    }
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-white shadow-sm">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-sm font-semibold text-ink">Status Layanan Non-Aktif Terbaru</h2>
      </div>

      <div className="flex-1 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-y border-border bg-canvas/60">
              <th className="px-4 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                Aplikasi
              </th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                Perangkat Daerah
              </th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                Status
              </th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                Waktu
              </th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                Durasi
              </th>
              <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-[10px] text-ink/50 text-right">
                Aksi
              </th>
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
                        <span className="font-medium text-ink line-clamp-1 max-w-[160px]">
                          {ev.appName}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-ink/65 max-w-[120px]">
                      <span className="line-clamp-1">
                        {ev.opdName.replace(/Dinas |Badan /, "")}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                          statusBadge.badgeClass
                        )}
                      >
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
                        onClick={() => setSelectedEventId(ev.id)}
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
        <Link href="/status" className="text-xs font-semibold text-brand hover:underline">
          Lihat Semua Status Aktif & Non-Aktif →
        </Link>
      </div>

      <StatusDetailModal
        eventItem={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
}
