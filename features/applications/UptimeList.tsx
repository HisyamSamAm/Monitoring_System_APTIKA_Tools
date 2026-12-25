"use client";

import { useMemo, useState } from "react";
import {
  Globe,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Trash2,
  X as XIcon,
  Zap,
} from "lucide-react";

import { useAuth } from "@/shared/lib/auth-context";
import { cn } from "@/shared/lib/utils";
import { AddApplicationModal } from "./AddApplicationModal";
import { deleteApplication } from "./api";
import { STATUS_VISUAL_CONFIG, useLiveUptimeServices } from "./TopUptimeWidget";
import type { EditableApplication } from "./types";

export function UptimeList() {
  const { canManageApps, canDeleteApps } = useAuth();
  const { services: liveServices, refresh } = useLiveUptimeServices();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [hoveredBar, setHoveredBar] = useState<{
    serviceId: string;
    dayIndex: number;
    date: string;
    uptimePercent: number;
  } | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<EditableApplication | null>(null);

  const handleDeleteApp = async (id: string, name: string) => {
    if (window.confirm(`Apakah kamu yakin ingin menghapus aplikasi "${name}"?`)) {
      try {
        await deleteApplication(id);
        await refresh();
      } catch (err: any) {
        alert(err?.message || "Terjadi kesalahan saat menghapus");
      }
    }
  };

  const filtered = useMemo(() => {
    return liveServices
      .filter((srv) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !srv.name.toLowerCase().includes(q) &&
            !srv.opdName.toLowerCase().includes(q) &&
            !srv.url.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        if (statusFilter !== "all" && srv.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => (b.uptime30Days ?? -1) - (a.uptime30Days ?? -1));
  }, [liveServices, searchQuery, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-card bg-surface p-3.5 shadow-soft dark:border dark:border-subtle">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            placeholder="Cari layanan, instansi, atau URL..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-full border border-subtle bg-surface-muted py-2 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted transition hover:bg-surface hover:text-ink"
              title="Hapus pencarian"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-full border border-hairline bg-surface-muted p-1">
          {[
            { k: "all", l: "Semua" },
            { k: "online", l: "Online" },
            { k: "warning", l: "Warning" },
            { k: "offline", l: "Offline" },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                statusFilter === tab.k
                  ? "bg-surface text-ink shadow-sm dark:bg-brand dark:text-white"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              {tab.l}
            </button>
          ))}
        </div>

        {canManageApps() && (
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="ml-auto flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Tambah Website
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
        <div className="divide-y divide-hairline">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              Data layanan tidak ditemukan.
            </div>
          ) : (
            filtered.map((service) => {
              const st = STATUS_VISUAL_CONFIG[service.status];

              return (
                <div key={service.id} className="p-4 transition-colors hover:bg-surface-muted/50 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", st.dot)} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{service.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-subtle bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-secondary">
                            {service.opdCode}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded-full border border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                            <Timer className="h-2.5 w-2.5" />
                            {service.intervalSeconds}d
                          </span>
                          {service.isWafProtected && (
                            <span
                              className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8] dark:border-[#1E40AF]/50 dark:bg-[#172554]/50 dark:text-[#93C5FD]"
                              title={service.lastCheckReason}
                            >
                              WAF
                            </span>
                          )}
                          <a
                            href={service.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-0.5 text-[11px] text-brand hover:underline"
                          >
                            <Globe className="h-3 w-3" />
                            {service.url}
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          Respons
                        </p>
                        <p className="flex items-center gap-0.5 font-mono text-xs font-bold text-ink tabular-nums">
                          <Zap className="h-3 w-3 text-status-warning" />
                          {service.status === "offline"
                            ? "Non-Aktif"
                            : service.currentLatencyMs != null
                              ? `${service.currentLatencyMs}ms`
                              : "—"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          SSL
                        </p>
                        <p
                          className={cn(
                            "flex items-center gap-0.5 font-mono text-xs font-semibold tabular-nums",
                            service.sslStatus === "valid"
                              ? "text-status-online"
                              : service.sslStatus === "unknown"
                                ? "text-ink-muted"
                                : "text-status-warning"
                          )}
                        >
                          {service.sslStatus === "valid" ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {service.sslExpiryDays != null ? `${service.sslExpiryDays}h` : "—"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                          SLA 30H
                        </p>
                        <p className="font-mono text-sm font-bold text-ink tabular-nums">
                          {service.uptime30Days != null
                            ? `${service.uptime30Days.toFixed(2)}%`
                            : "Belum Diukur"}
                        </p>
                      </div>

                      {canManageApps(service.opdCode) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingApp({
                              id: service.id,
                              name: service.name,
                              url: service.url,
                              opdCode: service.opdCode,
                              intervalSeconds: service.intervalSeconds,
                              slaTargetPercent: service.slaTargetPercent,
                              expectedKeyword: service.expectedKeyword,
                              followRedirects: service.followRedirects,
                              status: service.status,
                            });
                            setIsAddModalOpen(true);
                          }}
                          className="rounded-full p-2 text-ink-muted transition-colors hover:bg-brand/10 hover:text-brand"
                          title="Edit Interval & Pengaturan Website"
                        >
                          <SlidersHorizontal className="h-4 w-4" />
                        </button>
                      )}

                      {canDeleteApps && (
                        <button
                          type="button"
                          onClick={() => handleDeleteApp(service.id, service.name)}
                          className="rounded-full p-2 text-ink-muted transition-colors hover:bg-status-offline/10 hover:text-status-offline"
                          title="Hapus Aplikasi"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-end gap-0.5">
                      {service.history30d.map((day, idx) => {
                        let barClass = "bg-status-online";
                        if (day.status === "warning") barClass = "bg-status-warning";
                        if (day.status === "offline") barClass = "bg-status-offline";

                        return (
                          <div
                            key={idx}
                            onMouseEnter={() =>
                              setHoveredBar({
                                serviceId: service.id,
                                dayIndex: idx,
                                date: day.date,
                                uptimePercent: day.uptimePercent,
                              })
                            }
                            onMouseLeave={() => setHoveredBar(null)}
                            className={cn(
                              "flex-1 cursor-pointer rounded-sm transition-opacity hover:opacity-70",
                              barClass
                            )}
                            style={{ height: 20 }}
                            title={`${day.date}: ${day.uptimePercent}%`}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-ink-muted">
                      <span>30 hari lalu</span>
                      {hoveredBar?.serviceId === service.id && (
                        <span className="font-mono font-semibold text-brand">
                          {hoveredBar.date}: {hoveredBar.uptimePercent}%
                        </span>
                      )}
                      <span>Hari ini</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <AddApplicationModal
        isOpen={isAddModalOpen}
        editingApp={editingApp}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingApp(null);
        }}
        onSuccess={() => {
          refresh();
        }}
      />
    </div>
  );
}
