"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import * as Switch from "@radix-ui/react-switch";
import { Bell, ChevronDown, LogOut, Menu, Search } from "lucide-react";

import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { formatWibClock } from "@/shared/lib/date";
import { cn } from "@/shared/lib/utils";

interface MonitoringHeaderProps {
  onOpenSidebar: () => void;
  onOpenCommand?: () => void;
}

const TOP_NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/applications", label: "Layanan" },
  { href: "/status", label: "Non-Aktif" },
  { href: "/opd", label: "Perangkat Daerah" },
  { href: "/reports/uptime", label: "Laporan SLA" },
];

function resolveNotificationTarget(targetUrl?: string): string {
  if (!targetUrl) return "/notifications";
  if (targetUrl === "incidents") return "/status";
  if (targetUrl === "notifikasi") return "/notifications";
  return targetUrl.startsWith("/") ? targetUrl : `/${targetUrl}`;
}

export function MonitoringHeader({ onOpenSidebar, onOpenCommand }: MonitoringHeaderProps) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, logout, isExecutive } = useAuth();
  const {
    notifications,
    unreadCount,
    autoRefreshEnabled,
    setAutoRefreshEnabled,
    markNotificationRead,
  } = useMonitoringData();

  const [isProfileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isNotifOpen, setNotifOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const recentNotifs = notifications.filter((n) => !n.isRead).slice(0, 4);
  const liveClockLabel = mounted ? formatWibClock(currentTime) : "--:--:-- WIB";

  const severityDotColor = (severity: string) => {
    if (severity === "critical") return "bg-status-offline";
    if (severity === "warning") return "bg-status-warning";
    return "bg-brand";
  };

  return (
    <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-7">
        {/* Left: Mobile Menu + Brand Capsule + Live WIB Ticker */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-soft hover:text-ink dark:border dark:border-subtle lg:hidden"
            aria-label="Buka navigasi"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-full bg-surface py-1.5 pl-2 pr-4 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] bg-brand text-white">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-white" />
            </span>
            <span className="text-sm font-bold tracking-tight text-ink">APTIKA</span>
          </Link>

          <div
            className="hidden items-center gap-2 rounded-full bg-surface px-3.5 py-2 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark sm:flex"
            aria-label="Status pemantauan real-time WIB"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                autoRefreshEnabled
                  ? "bg-status-online motion-safe:animate-pulse"
                  : "bg-ink-muted"
              )}
            />
            <span
              className={cn(
                "text-[11px] font-bold tracking-wider uppercase",
                autoRefreshEnabled ? "text-status-online" : "text-ink-muted"
              )}
            >
              {autoRefreshEnabled ? "LIVE" : "JEDA"}
            </span>
            <span className="font-mono text-xs font-medium text-ink-secondary tabular-nums">
              {liveClockLabel}
            </span>
          </div>
        </div>

        {/* Center: Floating Capsule Pill Navigation (CodeXr v14 + v21) */}
        <nav
          aria-label="Navigasi cepat atas"
          className="hidden items-center gap-0.5 rounded-full bg-surface p-1 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark xl:flex"
        >
          {TOP_NAV_ITEMS.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative rounded-full px-4 py-2 text-[13px] transition-colors whitespace-nowrap",
                  isActive
                    ? "font-semibold text-white"
                    : "font-medium text-ink-secondary hover:text-ink"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="topNavActivePill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-brand"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Cmd+K Search + Auto-cek Switch + Notification + Profile Capsule */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenCommand?.()}
            className="hidden h-10 w-48 items-center justify-between rounded-full bg-surface pl-4 pr-2.5 text-xs text-ink-muted shadow-soft transition-colors hover:text-ink dark:border dark:border-subtle dark:shadow-soft-dark md:flex"
            aria-label="Buka pencarian cepat"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Cari layanan...</span>
            </span>
            <kbd className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
              ⌘K
            </kbd>
          </button>

          <div className="hidden h-10 items-center gap-2.5 rounded-full bg-surface pl-3.5 pr-2.5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark sm:flex">
            <label
              htmlFor="auto-cek-switch"
              className="cursor-pointer select-none text-xs font-semibold text-ink whitespace-nowrap"
            >
              Auto-cek
            </label>
            <Switch.Root
              id="auto-cek-switch"
              checked={autoRefreshEnabled}
              onCheckedChange={setAutoRefreshEnabled}
              aria-label="Aktifkan pembaruan otomatis 15 detik"
              className={cn(
                "relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors",
                autoRefreshEnabled ? "bg-brand" : "bg-subtle"
              )}
            >
              <Switch.Thumb
                className={cn(
                  "block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform",
                  autoRefreshEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
                )}
              />
            </Switch.Root>
          </div>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileMenuOpen(false);
              }}
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-secondary shadow-soft transition-colors hover:text-ink dark:border dark:border-subtle dark:shadow-soft-dark"
              aria-label="Notifikasi"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 font-mono text-[9px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-card border border-subtle bg-surface shadow-soft-lg dark:shadow-soft-dark">
                <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
                  <span className="text-xs font-bold text-ink">Notifikasi Terbaru</span>
                  {!isExecutive && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await markNotificationRead("all");
                        } catch {
                          // ignore dropdown close error
                        }
                        setNotifOpen(false);
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-brand hover:underline"
                    >
                      Tandai Semua Dibaca
                    </button>
                  )}
                </div>
                <div className="divide-y divide-hairline">
                  {recentNotifs.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-ink-muted">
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
                        className="flex w-full cursor-pointer gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted"
                      >
                        <div
                          className={cn(
                            "mt-1 h-2 w-2 shrink-0 rounded-full",
                            severityDotColor(n.severity)
                          )}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{n.title}</p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-secondary">
                            {n.message}
                          </p>
                          <span className="font-mono text-[10px] text-ink-muted">
                            {n.timestamp}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
                <div className="border-t border-hairline px-4 py-2.5 text-center">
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

          {/* Profile Capsule */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex h-10 items-center gap-2 rounded-full bg-surface pl-1.5 pr-3 shadow-soft transition-colors hover:bg-surface-muted dark:border dark:border-subtle dark:shadow-soft-dark"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                {user?.initials || "US"}
              </span>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold leading-tight text-ink">
                  {user?.name || "Pengguna"}
                </p>
                <p className="text-[10px] leading-tight text-ink-muted">
                  {user?.roleLabel || "Operator"}
                </p>
              </div>
              <ChevronDown className="hidden h-3.5 w-3.5 text-ink-muted sm:block" />
            </button>

            {isProfileMenuOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-card border border-subtle bg-surface shadow-soft-lg dark:shadow-soft-dark">
                <div className="border-b border-hairline px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                      {user?.initials || "US"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{user?.name}</p>
                      <p className="truncate text-[11px] text-ink-muted">{user?.email}</p>
                      <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-brand">
                        {user?.roleLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-status-offline transition-colors hover:bg-red-500/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Keluar / Ganti Akun
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
