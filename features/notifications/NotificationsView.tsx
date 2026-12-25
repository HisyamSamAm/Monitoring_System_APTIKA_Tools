"use client";

import { useState } from "react";
import { Bell, CheckCircle2, RefreshCcw, Loader2, ChevronDown } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { EmptyState } from "@/shared/components/ui/EmptyState";

const SEVERITY_DOT: Record<string, string> = {
  critical: "bg-status-offline",
  warning: "bg-status-warning",
  success: "bg-status-online",
  info: "bg-brand",
};

export function NotificationsView() {
  const { isExecutive } = useAuth();
  const { notifications, unreadCount, isLoading, refreshAll, markNotificationRead } =
    useMonitoringData();
  const [visibleCount, setVisibleCount] = useState(15);

  const markAsRead = async (id: string) => {
    if (isExecutive) return;
    try {
      await markNotificationRead(id);
    } catch (err) {
      console.error("Gagal menandai dibaca:", err);
    }
  };

  const visibleNotifications = notifications.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface p-4 shadow-soft dark:border dark:border-subtle sm:px-5">
        <div>
          <h2 className="text-sm font-bold text-ink">Kotak Masuk Notifikasi</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {unreadCount > 0
              ? `${unreadCount} notifikasi belum dibaca dari ${notifications.length} total`
              : "Semua notifikasi telah dibaca"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isExecutive && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAsRead("all")}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand/20"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Tandai Semua Dibaca
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setVisibleCount(15);
              refreshAll();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-surface"
          >
            <RefreshCcw className="h-3.5 w-3.5" /> Segarkan
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-card bg-surface py-12 text-xs text-ink-muted shadow-soft dark:border dark:border-subtle">
          <Loader2 className="h-4 w-4 animate-spin text-brand" /> Memuat daftar notifikasi...
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Tidak ada notifikasi"
          description="Kotak masuk Anda bersih dari pemberitahuan status Non-Aktif."
          icon={Bell}
        />
      ) : (
        <div className="flex flex-col overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
          <div className="max-h-[600px] divide-y divide-hairline overflow-y-auto">
            {visibleNotifications.map((n, idx) => {
              const safeSeverity = n?.severity && SEVERITY_DOT[n.severity] ? n.severity : "info";

              let displayTitle =
                !n?.title || n.title === "undefined" || n.title === "null"
                  ? "Peringatan Sistem"
                  : n.title;

              if (displayTitle === "Peringatan Sistem" && n?.message?.includes("terdeteksi DOWN")) {
                displayTitle = n.message
                  .replace("Peringatan: Aplikasi ", "")
                  .replace(" terdeteksi DOWN.", "");
              }

              return (
                <div
                  key={n?.id ? String(n.id) : `notif-${idx}`}
                  className={cn(
                    "flex items-start justify-between gap-4 p-4 transition-colors sm:px-5",
                    !n?.isRead ? "bg-brand/5" : "hover:bg-surface-muted/50"
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
                        SEVERITY_DOT[safeSeverity]
                      )}
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-ink">{displayTitle}</p>

                        {!n?.isRead && (
                          <span className="rounded-full bg-brand px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                            Baru
                          </span>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {n?.message || "Tidak ada detail pesan."}
                      </p>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {n?.timestamp || "Waktu tidak diketahui"}
                      </p>
                    </div>
                  </div>

                  {!isExecutive && !n?.isRead && (
                    <button
                      type="button"
                      onClick={() => markAsRead(n?.id)}
                      className="shrink-0 whitespace-nowrap pt-1 text-[11px] font-semibold text-brand hover:underline"
                    >
                      Tandai Dibaca
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {visibleCount < notifications.length && (
            <div className="border-t border-hairline bg-surface-muted/50 p-3 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 15)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand transition hover:underline"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                Tampilkan lebih banyak ({notifications.length - visibleCount} tersisa)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
