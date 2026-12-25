"use client";

import { useState, useMemo, useEffect } from "react";
import { Search, History, ChevronRight, X, Loader2, RefreshCcw } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { formatWibDateTime } from "@/shared/lib/date";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { fetchAuditLogs } from "./api";
import type { LiveAuditLog } from "./types";

function getActionBadge(action: string) {
  const upper = action.toUpperCase();
  if (upper.includes("CREATE")) {
    return "bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#0F261F] dark:text-[#6EE7B7] dark:border-[#065F46]/50";
  }
  if (upper.includes("DELETE")) {
    return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50";
  }
  if (upper.includes("RETENTION") || upper.includes("SETTING")) {
    return "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-[#211936] dark:text-[#C4B5FD] dark:border-[#5B21B6]/50";
  }
  if (upper.includes("STATUS")) {
    return "bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0C4A6E]/40 dark:text-[#7DD3FC] dark:border-[#0369A1]/50";
  }
  return "bg-brand/10 text-brand border-brand/25";
}

function AuditDetailModal({ log, onClose }: { log: LiveAuditLog; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-card border border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface-muted px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-ink">{log.action}</h3>
            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
              {formatWibDateTime(log.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Pengguna
              </span>
              <span className="mt-0.5 block font-semibold text-ink">{log.userName}</span>
              <span className="font-mono text-[10px] text-ink-muted">{log.userEmail}</span>
            </div>
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Role
              </span>
              <span className="mt-0.5 block text-ink">{log.userRole}</span>
            </div>
            <div className="col-span-2">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Target
              </span>
              <span className="mt-0.5 block font-mono text-[11px] text-ink">{log.target}</span>
            </div>
          </div>

          {log.details && (
            <div className="space-y-1.5 rounded-2xl border border-hairline bg-surface-muted p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Detail Perubahan
              </span>
              <pre className="whitespace-pre-wrap break-all font-mono text-[11px] text-ink-secondary">
                {log.details}
              </pre>
            </div>
          )}

          <div className="text-right">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full bg-ink px-5 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-brand"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuditTrailView() {
  const [logs, setLogs] = useState<LiveAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLog, setSelectedLog] = useState<LiveAuditLog | null>(null);

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const data = await fetchAuditLogs();
      setLogs(data);
    } catch (err) {
      console.error("Gagal memuat audit log:", err);
      setLogs([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return logs;
    const q = searchQuery.toLowerCase();
    return logs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.target.toLowerCase().includes(q) ||
        a.userName.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-card bg-surface p-4 shadow-soft dark:border dark:border-subtle sm:px-5">
        <div className="relative min-w-[200px] max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            placeholder="Cari aksi, entitas, pengguna..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-surface"
        >
          <RefreshCcw className="h-3.5 w-3.5" /> Segarkan
        </button>

        <span className="ml-auto text-[11px] text-ink-muted">{filtered.length} entri ditampilkan</span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-card bg-surface py-12 text-xs text-ink-muted shadow-soft dark:border dark:border-subtle">
          <Loader2 className="h-4 w-4 animate-spin text-brand" /> Memuat catatan audit...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="Belum ada log aktivitas tercatat" icon={History} />
      ) : (
        <div className="overflow-x-auto rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-surface-muted/60">
                {["Waktu", "Pengguna", "Aksi", "Target", "Detail"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {filtered.map((log) => (
                <tr key={log.id} className="transition-colors hover:bg-surface-muted/50">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[10px] text-ink-secondary">
                    {formatWibDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-[11px] font-semibold text-ink">{log.userName}</p>
                    <p className="font-mono text-[10px] text-ink-muted">{log.userRole}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                        getActionBadge(log.action)
                      )}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="max-w-[240px] truncate px-4 py-3 text-ink-secondary">
                    {log.target}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                    >
                      Lihat <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-hairline px-5 py-3 text-[11px] text-ink-muted">
            {filtered.length} dari {logs.length} entri audit · Diskominfo Provinsi Jawa Barat
          </div>
        </div>
      )}

      {selectedLog && <AuditDetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />}
    </div>
  );
}
