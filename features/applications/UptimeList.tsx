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
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white p-3 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink/40 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari layanan, instansi, atau URL..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border bg-canvas py-1.5 pl-8 pr-8 text-xs text-ink placeholder:text-ink/40 focus:border-brand focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2 text-ink/40 hover:text-ink p-0.5 rounded-full hover:bg-slate-200/60 transition"
              title="Hapus pencarian"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex rounded-lg border border-border overflow-hidden">
          {[
            { k: "all", l: "Semua" },
            { k: "online", l: "Online" },
            { k: "warning", l: "Warning" },
            { k: "offline", l: "Offline" },
          ].map((tab, idx) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium transition-colors",
                idx > 0 && "border-l border-border",
                statusFilter === tab.k
                  ? "bg-brand text-white"
                  : "bg-white text-ink/60 hover:bg-canvas"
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
            className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 md:px-4 md:py-1.5 text-xs font-semibold rounded-lg shadow-sm transition-colors whitespace-nowrap ml-auto"
          >
            <Plus className="w-4 h-4" />
            Tambah Website
          </button>
        )}
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        <div className="divide-y divide-border/60">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink/50">
              Data layanan tidak ditemukan.
            </div>
          ) : (
            filtered.map((service) => {
              const st = STATUS_VISUAL_CONFIG[service.status];

              return (
                <div key={service.id} className="p-4 hover:bg-canvas/40 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", st.dot)} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{service.name}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink/60 border border-border uppercase">
                            {service.opdCode}
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 border border-slate-200">
                            <Timer className="h-2.5 w-2.5" />
                            {service.intervalSeconds}d
                          </span>
                          {service.isWafProtected && (
                            <span
                              className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200"
                              title={service.lastCheckReason}
                            >
                              WAF
                            </span>
                          )}
                          <a
                            href={service.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-0.5 font-mono text-[11px] text-brand hover:underline"
                          >
                            <Globe className="h-3 w-3" />
                            {service.url}
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-wider text-ink/40 font-semibold">
                          Respons
                        </p>
                        <p className="font-mono text-xs font-bold text-ink flex items-center gap-0.5">
                          <Zap className="h-3 w-3 text-amber-500" />
                          {service.status === "offline"
                            ? "Non-Aktif"
                            : service.currentLatencyMs != null
                              ? `${service.currentLatencyMs}ms`
                              : "—"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-wider text-ink/40 font-semibold">
                          SSL
                        </p>
                        <p
                          className={cn(
                            "font-mono text-xs font-semibold flex items-center gap-0.5",
                            service.sslStatus === "valid"
                              ? "text-emerald-700"
                              : service.sslStatus === "unknown"
                                ? "text-ink/40"
                                : "text-amber-600"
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
                        <p className="text-[10px] uppercase tracking-wider text-ink/40 font-semibold">
                          SLA 30H
                        </p>
                        <p className="font-mono text-sm font-bold text-ink">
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
                          className="p-2 text-slate-400 hover:text-brand hover:bg-brand/10 rounded-lg transition-colors"
                          title="Edit Interval & Pengaturan Website"
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                      )}

                      {canDeleteApps && (
                        <button
                          type="button"
                          onClick={() => handleDeleteApp(service.id, service.name)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors ml-2"
                          title="Hapus Aplikasi"
                        >
                          <Trash2 className="w-4 h-4" />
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
                              "flex-1 rounded-sm cursor-pointer transition-opacity hover:opacity-70",
                              barClass
                            )}
                            style={{ height: 20 }}
                            title={`${day.date}: ${day.uptimePercent}%`}
                          />
                        );
                      })}
                    </div>
                    <div className="flex justify-between mt-1 text-[10px] text-ink/35">
                      <span>30 hari lalu</span>
                      {hoveredBar?.serviceId === service.id && (
                        <span className="font-semibold text-brand">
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
