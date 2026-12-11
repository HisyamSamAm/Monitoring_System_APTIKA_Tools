"use client";

import { useState, useMemo, useEffect } from "react";
import { Search, History, ChevronRight, X, Loader2, RefreshCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/api-client";

interface LiveAuditLog {
  id: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
  userName: string;
  userEmail: string;
  userRole: string;
}

function getActionBadge(action: string) {
  const upper = action.toUpperCase();
  if (upper.includes("CREATE")) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (upper.includes("DELETE")) return "bg-red-100 text-red-700 border-red-200";
  if (upper.includes("RETENTION") || upper.includes("SETTING")) return "bg-purple-100 text-purple-700 border-purple-200";
  if (upper.includes("STATUS")) return "bg-teal-100 text-teal-800 border-teal-200";
  return "bg-brand-soft text-brand border-brand/30";
}

function AuditDetailModal({ log, onClose }: { log: LiveAuditLog; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-canvas/60">
          <div>
            <h3 className="text-sm font-bold text-ink">{log.action}</h3>
            <p className="text-[11px] font-mono text-ink/50 mt-0.5">
              {new Date(log.createdAt).toLocaleString("id-ID")} WIB
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-ink/40 hover:text-ink rounded-lg cursor-pointer"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase tracking-wider block">Pengguna</span>
              <span className="text-ink font-semibold mt-0.5 block">{log.userName}</span>
              <span className="text-[10px] text-ink/50 font-mono">{log.userEmail}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-ink/45 uppercase tracking-wider block">Role</span>
              <span className="text-ink mt-0.5 block">{log.userRole}</span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] font-bold text-ink/45 uppercase tracking-wider block">Target</span>
              <span className="text-ink mt-0.5 block font-mono text-[11px]">{log.target}</span>
            </div>
          </div>

          {log.details && (
            <div className="bg-canvas rounded-xl border border-border p-3.5 space-y-1.5">
              <span className="text-[10px] font-bold text-ink/45 uppercase tracking-wider block">Detail Perubahan</span>
              <pre className="text-[11px] font-mono text-ink/75 whitespace-pre-wrap break-all">
                {log.details}
              </pre>
            </div>
          )}

          <div className="text-right">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-ink/90 transition cursor-pointer"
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
      const data = await apiFetch<LiveAuditLog[]>("/api/audit-logs");
      setLogs(Array.isArray(data) ? data : []);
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
      <div className="rounded-xl border border-border bg-white p-4 shadow-sm flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink/40" />
          <input
            type="text"
            placeholder="Cari aksi, entitas, pengguna..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-border bg-canvas/40 py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-ink/40 focus:border-brand focus:bg-white focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink/70 hover:bg-border/60"
        >
          <RefreshCcw className="h-3.5 w-3.5" /> Segarkan
        </button>

        <span className="ml-auto text-[11px] text-ink/45">{filtered.length} entri ditampilkan</span>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 bg-white rounded-xl border border-border text-xs text-ink/50 gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-brand" /> Memuat catatan audit...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="Belum ada log aktivitas tercatat" icon={History} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
          <table className="w-full text-left text-xs min-w-[720px]">
            <thead>
              <tr className="border-b border-border bg-canvas/60">
                {["Waktu", "Pengguna", "Aksi", "Target", "Detail"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold uppercase tracking-wider text-[10px] text-ink/50">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-canvas/40 transition-colors">
                  <td className="px-4 py-3 font-mono text-[10px] text-ink/55 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString("id-ID")} WIB
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink text-[11px]">{log.userName}</p>
                    <p className="text-[10px] text-ink/45 font-mono">{log.userRole}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        getActionBadge(log.action)
                      )}
                    >
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink/65 max-w-[240px] truncate">{log.target}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex items-center gap-1 text-brand hover:underline text-[11px] font-semibold cursor-pointer"
                    >
                      Lihat <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-border px-4 py-2.5 text-[11px] text-ink/45">
            {filtered.length} dari {logs.length} entri audit · Diskominfo Provinsi Jawa Barat
          </div>
        </div>
      )}

      {selectedLog && <AuditDetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />}
    </div>
  );
}
