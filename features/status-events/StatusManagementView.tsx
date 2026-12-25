"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import {
  extractDomainLabel,
  getOpdMonogram,
  SERVICE_EVENT_STATUS_META,
  type CanonicalServiceEventStatus,
} from "./status-utils";
import { mapRawStatusEvent } from "./mapper";
import { updateServiceEventStatus } from "./api";
import { StatusDetailModal } from "./StatusDetailModal";
import { StatusInspectorPanel } from "./StatusInspectorPanel";
import type { ApiEventStatus } from "./types";

export function StatusManagementView() {
  const { statusEvents, applications, departments, isLoading, refreshAll } = useMonitoringData();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [mobileModalEventId, setMobileModalEventId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | CanonicalServiceEventStatus>("all");
  const [opdFilter, setOpdFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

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

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== "all" && ev.canonicalStatus !== statusFilter) return false;
      if (opdFilter !== "all" && ev.opdCode.toLowerCase() !== opdFilter.toLowerCase()) return false;
      if (q) {
        const domain = extractDomainLabel(ev.appUrl).toLowerCase();
        if (
          !ev.appName.toLowerCase().includes(q) &&
          !ev.ticketNumber.toLowerCase().includes(q) &&
          !ev.opdName.toLowerCase().includes(q) &&
          !domain.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [events, statusFilter, opdFilter, searchQuery]);

  // Safely fall back to first filtered item when filters narrow or list empties
  const activeDesktopEvent = useMemo(
    () => filtered.find((e) => e.id === selectedEventId) ?? filtered[0] ?? null,
    [filtered, selectedEventId]
  );

  const mobileModalEvent = useMemo(
    () => events.find((e) => e.id === mobileModalEventId) ?? null,
    [events, mobileModalEventId]
  );

  const handleRefreshAll = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, refreshAll]);

  const handleUpdateStatus = useCallback(
    async (id: string, newStatus: ApiEventStatus, note?: string) => {
      try {
        await updateServiceEventStatus(id, { status: newStatus, note });
        await refreshAll();
        if (newStatus === "resolved") {
          setMobileModalEventId(null);
        }
      } catch (e: any) {
        alert(e?.message || "Gagal menyinkronkan perubahan status ke server.");
      }
    },
    [refreshAll]
  );

  const handleSelectRow = (id: string) => {
    setSelectedEventId(id);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileModalEventId(id);
    }
  };

  const inactiveCount = useMemo(
    () => events.filter((i) => i.canonicalStatus === "inactive").length,
    [events]
  );
  const activeCount = useMemo(
    () => events.filter((i) => i.canonicalStatus === "active").length,
    [events]
  );
  const maintenanceCount = useMemo(
    () => events.filter((i) => i.canonicalStatus === "maintenance").length,
    [events]
  );

  const statusTabs: Array<{ k: "all" | CanonicalServiceEventStatus; l: string; count: number }> = [
    { k: "all", l: "Semua", count: events.length },
    { k: "inactive", l: "Non-Aktif", count: inactiveCount },
    { k: "active", l: "Aktif (Pulih)", count: activeCount },
    { k: "maintenance", l: "Pemeliharaan", count: maintenanceCount },
  ];

  return (
    <div className="w-full space-y-5 pb-10">
      {/* Action Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Inspeksi tangkapan layar arsip dan riwayat status layanan secara langsung di sisi kanan
        </p>
        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} aria-hidden="true" />
          Cek Ulang Semua
        </button>
      </div>

      {/* Top 3 Soft Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[22px] bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Total Catatan Status</span>
            <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight text-ink tabular-nums">
            {events.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Tercatat dari {applications.length} layanan terpantau
          </p>
        </div>

        <div className="rounded-[22px] bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Berlangsung (Non-Aktif)</span>
            <span className="h-2 w-2 rounded-full bg-status-offline" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight text-status-offline tabular-nums">
            {inactiveCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Memerlukan verifikasi atau pemulihan layanan
          </p>
        </div>

        <div className="rounded-[22px] bg-surface p-5 shadow-soft dark:border dark:border-subtle">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">Aktif Pulih &amp; Pemeliharaan</span>
            <span className="h-2 w-2 rounded-full bg-status-online" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight text-ink tabular-nums">
            {activeCount + maintenanceCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            <span className="font-mono font-semibold text-status-online tabular-nums">
              {activeCount}
            </span>{" "}
            pulih ·{" "}
            <span className="font-mono font-semibold text-ink-secondary tabular-nums">
              {maintenanceCount}
            </span>{" "}
            pemeliharaan
          </p>
        </div>
      </div>

      {/* Master-Detail Split Grid */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left Master List */}
        <section className="space-y-4 rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle lg:col-span-6">
          {/* Capsule Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-hairline bg-surface-muted p-1">
            {statusTabs.map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => setStatusFilter(tab.k)}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  statusFilter === tab.k
                    ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {tab.l}
                <span className="font-mono text-[10px] opacity-75 tabular-nums">{tab.count}</span>
              </button>
            ))}
          </div>

          {/* Search & OPD Filter Pills */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                placeholder="Cari aplikasi, domain, OPD..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full border border-subtle bg-surface-muted py-2 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative">
              <Filter
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <select
                value={opdFilter}
                onChange={(e) => setOpdFilter(e.target.value)}
                aria-label="Filter Perangkat Daerah"
                className="w-full cursor-pointer appearance-none rounded-full border border-subtle bg-surface-muted py-2 pl-9 pr-7 text-xs text-ink transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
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

          {/* Selectable Service List */}
          {isLoading && events.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-ink-muted">
              <Loader2 className="h-6 w-6 animate-spin text-brand" aria-hidden="true" />
              <span className="text-xs font-medium">
                Memuat data status Aktif &amp; Non-Aktif real-time...
              </span>
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada catatan status ditemukan"
              description="Ubah filter status atau kata kunci pencarian untuk melihat riwayat layanan."
              icon={AlertTriangle}
            />
          ) : (
            <div className="divide-y divide-hairline">
              {filtered.map((ev) => {
                const st = SERVICE_EVENT_STATUS_META[ev.canonicalStatus];
                const monogram = getOpdMonogram(ev.opdName || ev.appName);
                const domain = extractDomainLabel(ev.appUrl);
                const isSelected = activeDesktopEvent?.id === ev.id;

                return (
                  <div key={ev.id} className="py-1.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => handleSelectRow(ev.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                        isSelected
                          ? "bg-surface-muted ring-[1.5px] ring-ink dark:ring-brand"
                          : "hover:bg-surface-muted/60"
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                            monogram.toneClass
                          )}
                          aria-hidden="true"
                        >
                          {monogram.initials}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-ink" title={ev.appName}>
                            {ev.appName}
                          </p>
                          <p className="truncate text-[11px] text-ink-muted" title={ev.opdName}>
                            {domain ? `${domain} · ` : ""}
                            {ev.opdName.replace(/^(Dinas|Badan)\s+/i, "")}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
                            {ev.startedAt} · {ev.duration.replace(" (Selesai)", "")}
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                          st.badgeClass
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", st.dotClass)}
                          aria-hidden="true"
                        />
                        {st.label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer Counter */}
          <div className="flex items-center justify-between border-t border-hairline pt-3 text-[11px] text-ink-muted">
            <span>
              Menampilkan <span className="font-mono font-semibold text-ink">{filtered.length}</span>{" "}
              dari <span className="font-mono font-semibold text-ink">{events.length}</span> catatan
            </span>
            <span className="hidden sm:inline">Diskominfo Jawa Barat</span>
          </div>
        </section>

        {/* Right Sticky Live Inspector (Desktop lg+) */}
        <aside className="hidden rounded-card bg-surface p-4 shadow-soft dark:border dark:border-subtle lg:sticky lg:top-[88px] lg:col-span-6 lg:block">
          {activeDesktopEvent ? (
            <StatusInspectorPanel
              key={activeDesktopEvent.id}
              eventItem={activeDesktopEvent}
              onUpdateStatus={handleUpdateStatus}
              onRecheck={handleRefreshAll}
            />
          ) : (
            <EmptyState
              title="Tidak ada layanan terpilih"
              description="Sesuaikan filter di sebelah kiri untuk menginspeksi arsip tangkapan layar dan kronologi layanan."
              icon={CheckCircle2}
            />
          )}
        </aside>
      </div>

      {/* Responsive Modal Inspector for Tablet & Mobile (< lg) */}
      <StatusDetailModal
        eventItem={mobileModalEvent}
        onClose={() => setMobileModalEventId(null)}
        onUpdateStatus={handleUpdateStatus}
        onRecheck={handleRefreshAll}
      />
    </div>
  );
}
