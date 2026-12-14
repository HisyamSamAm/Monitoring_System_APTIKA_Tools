"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Calendar,
  ChevronDown,
  LogOut,
  Menu,
  RefreshCcw,
} from "lucide-react";

import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { formatWibClock, formatWibDateTime } from "@/shared/lib/date";
import { cn } from "@/shared/lib/utils";

interface MonitoringHeaderProps {
  onOpenSidebar: () => void;
}

function resolveNotificationTarget(targetUrl?: string): string {
  if (!targetUrl) return "/notifications";
  if (targetUrl === "incidents") return "/status";
  if (targetUrl === "notifikasi") return "/notifications";
  return targetUrl.startsWith("/") ? targetUrl : `/${targetUrl}`;
}

export function MonitoringHeader({ onOpenSidebar }: MonitoringHeaderProps) {
  const router = useRouter();
  const { user, logout, isExecutive } = useAuth();
  const { notifications, unreadCount, refreshAll, markNotificationRead } = useMonitoringData();
  const [isProfileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isNotifOpen, setNotifOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => setCurrentTime(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const recentNotifs = notifications.filter((n) => !n.isRead).slice(0, 3);
  const dateLabel = mounted
    ? `${formatWibDateTime(currentTime).replace(/\s*WIB$/, "")} · ${formatWibClock(currentTime)}`
    : "Memuat...";

  const severityDotColor = (severity: string) => {
    if (severity === "critical") return "bg-status-offline";
    if (severity === "warning") return "bg-status-warning";
    return "bg-brand";
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-white px-4 shadow-sm">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-md p-1.5 text-ink/50 hover:bg-canvas lg:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div
          className="hidden items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink/70 md:flex"
          aria-label="Tanggal dan waktu WIB"
        >
          <Calendar className="h-3.5 w-3.5 text-brand" />
          <span>{dateLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => refreshAll()}
          title="Segarkan data monitoring sekarang"
          className="hidden items-center gap-1.5 rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-status-online hover:bg-canvas/80 sm:flex"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          Auto Refresh 15s
          <span className="h-1.5 w-1.5 rounded-full bg-status-online motion-safe:animate-pulse" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen(!isNotifOpen);
              setProfileMenuOpen(false);
            }}
            className="relative rounded-lg border border-border bg-canvas p-2 text-ink/60 hover:bg-border"
            aria-label="Notifikasi"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-status-offline font-mono text-[9px] font-bold text-white px-0.5">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 rounded-xl border border-border bg-white shadow-xl z-50 overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <span className="text-xs font-bold text-ink">Notifikasi Terbaru</span>
                {!isExecutive && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await markNotificationRead("all");
                      } catch {
                        // ignore error on dropdown close
                      }
                      setNotifOpen(false);
                    }}
                    className="text-[11px] font-semibold text-brand cursor-pointer hover:underline"
                  >
                    Tandai Semua Dibaca
                  </button>
                )}
              </div>
              <div className="divide-y divide-border/50">
                {recentNotifs.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs text-ink/50">
                    Tidak ada notifikasi baru
                  </div>
                ) : (
                  recentNotifs.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        router.push(resolveNotificationTarget(n.targetUrl));
                        setNotifOpen(false);
                      }}
                      className="w-full flex cursor-pointer gap-3 px-4 py-3 hover:bg-canvas/60 transition-colors text-left"
                    >
                      <div
                        className={cn(
                          "mt-1 h-2 w-2 shrink-0 rounded-full",
                          severityDotColor(n.severity)
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate">{n.title}</p>
                        <p className="text-[11px] text-ink/60 mt-0.5 line-clamp-1">{n.message}</p>
                        <span className="text-[10px] text-ink/40 font-mono">{n.timestamp}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
              <div className="border-t border-border px-4 py-2.5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    router.push("/notifications");
                    setNotifOpen(false);
                  }}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Lihat Semua Notifikasi →
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileMenuOpen(!isProfileMenuOpen);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg border border-border bg-canvas px-2 py-1.5 hover:bg-border transition-colors"
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold shadow-sm",
                user?.avatarBg || "bg-brand text-white"
              )}
            >
              {user?.initials || "US"}
            </span>
            <div className="hidden text-left sm:block">
              <p className="text-[12px] font-semibold text-ink leading-tight">
                {user?.name || "Pengguna"}
              </p>
              <p className="text-[10px] text-ink/50 leading-tight">
                {user?.roleLabel || "Operator"}
              </p>
            </div>
            <ChevronDown className="hidden h-3.5 w-3.5 text-ink/40 sm:block" />
          </button>

          {isProfileMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-white shadow-xl z-50 overflow-hidden">
              <div className="border-b border-border px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold",
                      user?.avatarBg || "bg-brand text-white"
                    )}
                  >
                    {user?.initials || "US"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-ink">{user?.name}</p>
                    <p className="truncate text-[11px] text-ink/50">{user?.email}</p>
                    <span className="mt-0.5 inline-block rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
                      {user?.roleLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar / Ganti Akun
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
