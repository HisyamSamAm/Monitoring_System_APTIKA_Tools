"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Building2,
  Clock,
  Download,
  FileText,
  History,
  LayoutDashboard,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { SidebarBadge, type SidebarBadgeVariant } from "@/shared/components/ui/SidebarBadge";
import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";

interface NavItem {
  href: string;
  name: string;
  icon: React.ElementType;
  badge?: string;
  badgeVariant?: SidebarBadgeVariant;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

interface MonitoringSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

function RailTooltipButton({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={10}
          className="z-50 rounded-full bg-ink px-3 py-1.5 text-[11px] font-semibold text-surface shadow-soft-lg"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function MonitoringSidebar({ isOpen = false, onClose }: MonitoringSidebarProps) {
  const pathname = usePathname() || "/";
  const { resolvedTheme, setTheme } = useTheme();
  const { user, isSuperAdmin } = useAuth();
  const {
    applications,
    opdCount,
    unreadCount,
    inactiveServiceCount,
    sslWarningCount,
    isLoading,
    layoutMode,
    setLayoutMode,
  } = useMonitoringData();

  const [mounted, setMounted] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const totalAppsCount = isLoading && applications.length === 0 ? null : applications.length;
  const isDark = mounted && resolvedTheme === "dark";

  const navGroups: NavGroup[] = [
    {
      title: "MONITORING UTAMA",
      items: [
        { href: "/", name: "Dashboard", icon: LayoutDashboard },
        {
          href: "/applications",
          name: "Daftar Aplikasi & Uptime",
          icon: Server,
          badge: totalAppsCount !== null ? String(totalAppsCount) : "...",
          badgeVariant: "neutral",
        },
        {
          href: "/status",
          name: "Status Aktif & Non-Aktif",
          icon: AlertTriangle,
          badge: inactiveServiceCount > 0 ? `${inactiveServiceCount} Non-Aktif` : undefined,
          badgeVariant: "red",
        },
        {
          href: "/ssl",
          name: "SSL Certificate",
          icon: ShieldCheck,
          badge: sslWarningCount > 0 ? `${sslWarningCount} Warn` : undefined,
          badgeVariant: "amber",
        },
        { href: "/response-time", name: "Response Time", icon: Clock },
      ],
    },
    {
      title: "PERANGKAT DAERAH",
      items: [
        {
          href: "/opd",
          name: "Dashboard OPD",
          icon: Building2,
          badge: opdCount > 0 ? `${opdCount} OPD` : undefined,
          badgeVariant: "blue",
        },
      ],
    },
    {
      title: "LAPORAN",
      items: [
        { href: "/reports/uptime", name: "Laporan Uptime", icon: FileText },
        { href: "/reports/disruptions", name: "Laporan Non-Aktif", icon: AlertOctagon },
        { href: "/reports/export", name: "Ekspor Laporan", icon: Download },
      ],
    },
    {
      title: "PENGATURAN",
      items: [
        {
          href: "/notifications",
          name: "Notifikasi",
          icon: Bell,
          badge: unreadCount > 0 ? String(unreadCount) : undefined,
          badgeVariant: "red",
        },
        ...(isSuperAdmin
          ? [
              { href: "/users", name: "User & Role", icon: Users },
              { href: "/integrations", name: "Integrasi", icon: Share2 },
              { href: "/audit-trail", name: "Audit Trail", icon: History },
              { href: "/settings", name: "Pengaturan", icon: Settings },
            ]
          : []),
      ],
    },
  ];

  const primaryRailItems: Array<{
    href: string;
    name: string;
    icon: React.ElementType;
    badgeCount?: number;
  }> = [
    { href: "/", name: "Overview", icon: LayoutDashboard },
    { href: "/applications", name: "Daftar Aplikasi", icon: Server },
    {
      href: "/status",
      name: "Status Aktif & Non-Aktif",
      icon: AlertTriangle,
      badgeCount: inactiveServiceCount,
    },
    { href: "/opd", name: "Perangkat Daerah", icon: Building2 },
    { href: "/reports/uptime", name: "Laporan Uptime & SLA", icon: FileText },
  ];

  const secondaryPopoverItems: NavItem[] = [
    {
      href: "/ssl",
      name: "Sertifikat SSL/TLS",
      icon: ShieldCheck,
      badge: sslWarningCount > 0 ? String(sslWarningCount) : undefined,
      badgeVariant: "amber",
    },
    { href: "/response-time", name: "Response Time", icon: Clock },
    { href: "/reports/disruptions", name: "Laporan Non-Aktif", icon: AlertOctagon },
    { href: "/reports/export", name: "Ekspor Laporan", icon: Download },
    {
      href: "/notifications",
      name: "Notifikasi",
      icon: Bell,
      badge: unreadCount > 0 ? String(unreadCount) : undefined,
      badgeVariant: "red",
    },
    ...(isSuperAdmin
      ? [
          { href: "/users", name: "User & Role", icon: Users },
          { href: "/integrations", name: "Integrasi", icon: Share2 },
          { href: "/audit-trail", name: "Audit Trail", icon: History },
          { href: "/settings", name: "Pengaturan Sistem", icon: Settings },
        ]
      : []),
  ];

  const isRouteActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  const isSecondaryActive = secondaryPopoverItems.some((item) => isRouteActive(item.href));

  return (
    <>
      {/* Desktop Floating 3-Capsule Icon Rail (CodeXr v14 / Relay style) */}
      {layoutMode === "focus" && (
        <button
          type="button"
          onClick={() => setLayoutMode("default")}
          aria-label="Keluar mode fokus"
          title="Tampilkan rail navigasi"
          className="fixed bottom-6 left-4 z-40 hidden h-10 w-10 items-center justify-center rounded-full border border-subtle bg-surface text-brand shadow-soft transition-colors hover:bg-surface-muted lg:flex dark:shadow-soft-dark"
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      <aside
        aria-label="Navigasi utama"
        aria-hidden={layoutMode === "focus"}
        className={cn(
          "fixed bottom-6 left-5 top-[84px] z-40 hidden w-[52px] flex-col items-center justify-between transition-all duration-200 lg:flex",
          layoutMode === "focus"
            ? "-translate-x-24 opacity-0 pointer-events-none"
            : "translate-x-0 opacity-100"
        )}
      >
        {/* Capsule 1: Dual-Mode Theme Switcher */}
        <div className="flex flex-col items-center gap-1.5 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
          <RailTooltipButton label="Mode Terang (Light)">
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-label="Aktifkan mode terang"
              aria-pressed={!isDark}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                !isDark
                  ? "bg-ink text-surface shadow-sm"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              )}
            >
              <Sun className="h-4 w-4" aria-hidden="true" />
            </button>
          </RailTooltipButton>
          <RailTooltipButton label="Mode Gelap (NOC Dark)">
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-label="Aktifkan mode gelap"
              aria-pressed={isDark}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                isDark
                  ? "bg-brand text-white shadow-sm"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              )}
            >
              <Moon className="h-4 w-4" aria-hidden="true" />
            </button>
          </RailTooltipButton>
        </div>

        {/* Capsule 2: Primary Nav Icons + Expandable Secondary Routes Popover */}
        <div className="relative flex flex-col items-center gap-2 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
          {primaryRailItems.map((item) => {
            const active = isRouteActive(item.href);
            const Icon = item.icon;
            return (
              <RailTooltipButton key={item.href} label={item.name}>
                <Link
                  href={item.href}
                  aria-label={item.name}
                  className={cn(
                    "relative flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                    active
                      ? "bg-ink text-surface shadow-sm"
                      : "text-ink-muted hover:bg-surface-muted hover:text-ink"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      !active && item.badgeCount && item.badgeCount > 0 ? "text-status-offline" : ""
                    )}
                    aria-hidden="true"
                  />
                  {item.badgeCount != null && item.badgeCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ink px-1 font-mono text-[9px] font-bold text-surface dark:bg-status-offline dark:text-white">
                      {item.badgeCount > 99 ? "99+" : item.badgeCount}
                    </span>
                  )}
                </Link>
              </RailTooltipButton>
            );
          })}

          <RailTooltipButton label="Menu Lainnya & Admin">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-label="Buka menu lainnya"
              aria-expanded={moreOpen}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                moreOpen || isSecondaryActive
                  ? "bg-brand text-white shadow-sm"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              )}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>
          </RailTooltipButton>

          {moreOpen && (
            <div className="absolute left-full top-1/2 ml-3 w-60 -translate-y-1/2 rounded-card border border-subtle bg-surface p-2 shadow-soft-lg dark:shadow-soft-dark">
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Monitoring & Sistem
              </p>
              <div className="space-y-0.5">
                {secondaryPopoverItems.map((item) => {
                  const active = isRouteActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                        active
                          ? "bg-brand text-white"
                          : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {item.badge && (
                        <SidebarBadge variant={active ? "active" : (item.badgeVariant ?? "neutral")}>
                          {item.badge}
                        </SidebarBadge>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Capsule 3: Focus Mode & Settings Shortcut */}
        <div className="flex flex-col items-center gap-1.5 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark">
          <RailTooltipButton
            label={layoutMode === "focus" ? "Keluar Mode Fokus" : "Mode Fokus (Redupkan Rail)"}
          >
            <button
              type="button"
              onClick={() => setLayoutMode(layoutMode === "focus" ? "default" : "focus")}
              aria-label="Ubah mode fokus"
              aria-pressed={layoutMode === "focus"}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                layoutMode === "focus"
                  ? "bg-brand-soft text-brand"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              )}
            >
              {layoutMode === "focus" ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </RailTooltipButton>
          {isSuperAdmin && (
            <RailTooltipButton label="Pengaturan Sistem">
              <Link
                href="/settings"
                aria-label="Pengaturan Sistem"
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                  isRouteActive("/settings")
                    ? "bg-ink text-surface"
                    : "text-ink-muted hover:bg-surface-muted hover:text-ink"
                )}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
            </RailTooltipButton>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer (all 14 routes + theme toggle) */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between border-r border-subtle bg-surface text-ink transition-transform duration-200 lg:hidden",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Navigasi mobile"
      >
        <div className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-hairline p-4">
            <Link
              href="/"
              onClick={() => onClose?.()}
              className="flex min-w-0 items-center gap-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-xs font-bold text-white">
                SM
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold tracking-tight text-ink">
                  APTIKA Monitor
                </p>
                <p className="text-[10px] font-medium text-ink-muted">Pemprov Jawa Barat</p>
              </div>
            </Link>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label="Tutup navigasi"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <nav className="flex-1 space-y-4 overflow-y-auto p-3">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const active = isRouteActive(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => onClose?.()}
                      className={cn(
                        "flex w-full items-center justify-between rounded-full px-3.5 py-2 text-xs font-semibold transition-colors",
                        active
                          ? "bg-brand text-white"
                          : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {item.badge && (
                        <SidebarBadge
                          variant={active ? "active" : (item.badgeVariant ?? "neutral")}
                          className="ml-1 shrink-0"
                        >
                          {item.badge}
                        </SidebarBadge>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="border-t border-hairline p-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-muted p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                {user?.initials || "US"}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">
                  {user?.name || "Pengguna"}
                </p>
                <p className="truncate text-[10px] text-ink-muted">
                  {user?.roleLabel || "Operator"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label="Ganti tema"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-soft"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
