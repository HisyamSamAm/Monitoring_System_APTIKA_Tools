"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, MoreHorizontal, Search, X } from "lucide-react";

import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";
import {
  extractDomainLabel,
  getOpdMonogram,
  SERVICE_EVENT_STATUS_META,
  type CanonicalServiceEventStatus,
} from "./status-utils";
import { mapRawStatusEvent } from "./mapper";
import { updateServiceEventStatus } from "./api";
import { StatusDetailModal } from "./StatusDetailModal";
import type { ApiEventStatus } from "./types";

interface StatusEventTableProps {
  limit?: number;
}

type TableFilter = "all" | CanonicalServiceEventStatus;

export function StatusEventTable({ limit = 6 }: StatusEventTableProps) {
  const { statusEvents, applications, refreshAll } = useMonitoringData();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TableFilter>("all");
  const [query, setQuery] = useState("");

  const appLookup = useMemo(() => {
    const map = new Map<string, any>();
    applications.forEach((app: any) => map.set(String(app.id), app));
    return map;
  }, [applications]);

  const events = useMemo(
    () => statusEvents.map((ev: any) => mapRawStatusEvent(ev, appLookup)),
    [statusEvents, appLookup]
  );

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (filter !== "all" && ev.canonicalStatus !== filter) return false;
      if (q) {
        const domain = extractDomainLabel(ev.appUrl).toLowerCase();
        if (
          !ev.appName.toLowerCase().includes(q) &&
          !ev.opdName.toLowerCase().includes(q) &&
          !domain.includes(q) &&
          !ev.ticketNumber.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [events, filter, query]);

  const displayed = filteredEvents.slice(0, limit);
  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const inactiveCount = useMemo(
    () => events.filter((e) => e.canonicalStatus === "inactive").length,
    [events]
  );
  const recoveredCount = useMemo(
    () => events.filter((e) => e.canonicalStatus === "active").length,
    [events]
  );

  const handleUpdateStatus = async (id: string, newStatus: ApiEventStatus, note?: string) => {
    try {
      await updateServiceEventStatus(id, { status: newStatus, note });
      await refreshAll();
      if (newStatus === "resolved") {
        setSelectedEventId(null);
      }
    } catch (error: any) {
      alert(error?.message || "Terjadi kesalahan sistem.");
    }
  };

  const tabs: Array<{ key: TableFilter; label: string; count: number }> = [
    { key: "all", label: "Semua", count: events.length },
    { key: "inactive", label: "Non-Aktif", count: inactiveCount },
    { key: "active", label: "Aktif (Pulih)", count: recoveredCount },
  ];

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
      {/* Integrated Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            Status Layanan Non-Aktif Terbaru
          </h2>
          <p className="text-xs text-ink-muted">
            Klik baris atau tombol aksi untuk membuka inspeksi tangkapan layar &amp; kronologi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Capsule Filter Pills */}
          <div className="flex items-center gap-1 rounded-full bg-surface-muted p-1 border border-hairline">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  filter === tab.key
                    ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.label}
                <span className="font-mono text-[10px] opacity-75 tabular-nums">{tab.count}</span>
              </button>
            ))}
          </div>

          {/* Inline Pill Search */}
          <div className="relative min-w-[200px] sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari aplikasi atau domain..."
              className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Flat Operational Table */}
      <div className="flex-1 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-y border-hairline bg-surface-muted/50">
              <th className="px-5 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted sm:px-6">
                Layanan &amp; Domain
              </th>
              <th className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Perangkat Daerah
              </th>
              <th className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Status
              </th>
              <th className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Waktu (WIB)
              </th>
              <th className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Durasi
              </th>
              <th className="px-5 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wider text-ink-muted sm:px-6">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {displayed.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-xs font-medium text-ink-muted">
                  {events.length === 0
                    ? "Semua layanan beroperasi Aktif. Tidak ada status Non-Aktif yang tercatat."
                    : "Tidak ada layanan yang cocok dengan filter atau kata kunci pencarian."}
                </td>
              </tr>
            ) : (
              displayed.map((ev) => {
                const statusBadge = SERVICE_EVENT_STATUS_META[ev.canonicalStatus];
                const monogram = getOpdMonogram(ev.opdName || ev.appName);
                const domain = extractDomainLabel(ev.appUrl);
                return (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEventId(ev.id)}
                    className="group cursor-pointer transition-colors hover:bg-surface-muted/60"
                  >
                    <td className="px-5 py-3 sm:px-6">
                      <div className="flex min-w-0 max-w-[260px] items-center gap-3">
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                            monogram.toneClass
                          )}
                          aria-hidden="true"
                        >
                          {monogram.initials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-ink" title={ev.appName}>
                            {ev.appName}
                          </p>
                          <p className="truncate text-[11px] text-ink-muted" title={domain || ev.ticketNumber}>
                            {domain || ev.ticketNumber}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="min-w-0 max-w-[180px]">
                        <p
                          className="truncate text-ink-secondary"
                          title={ev.opdName}
                        >
                          {ev.opdName.replace(/^(Dinas|Badan)\s+/i, "")}
                        </p>
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          statusBadge.badgeClass
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", statusBadge.dotClass)}
                          aria-hidden="true"
                        />
                        {statusBadge.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] text-ink-secondary tabular-nums">
                      {ev.startedAt.split(",")[1]?.trim() || ev.startedAt}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] text-ink-muted tabular-nums">
                      {ev.duration.replace(" (Selesai)", "")}
                    </td>
                    <td className="px-5 py-3 text-right sm:px-6">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEventId(ev.id);
                        }}
                        aria-label={`Inspeksi detail ${ev.appName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface text-ink-muted transition-colors hover:border-brand/40 hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Link */}
      <div className="flex items-center justify-between border-t border-hairline px-5 py-3 sm:px-6">
        <span className="text-[11px] text-ink-muted">
          Menampilkan <span className="font-mono font-semibold text-ink">{displayed.length}</span> dari{" "}
          <span className="font-mono font-semibold text-ink">{filteredEvents.length}</span> catatan
        </span>
        <Link
          href="/status"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand transition-opacity hover:opacity-80"
        >
          Lihat Semua Status &amp; Inspeksi
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <StatusDetailModal
        eventItem={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onUpdateStatus={handleUpdateStatus}
        onRecheck={refreshAll}
      />
    </section>
  );
}
