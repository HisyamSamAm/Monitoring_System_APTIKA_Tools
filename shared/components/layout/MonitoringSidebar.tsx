"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Server,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Building2,
  FileText,
  AlertOctagon,
  Download,
  Bell,
  Users,
  Share2,
  History,
  Settings,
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

export function MonitoringSidebar({ isOpen = false, onClose }: MonitoringSidebarProps) {
  const pathname = usePathname() || "/";
  const { user, isSuperAdmin } = useAuth();
  const {
    applications,
    opdCount,
    unreadCount,
    inactiveServiceCount,
    sslWarningCount,
    isLoading,
  } = useMonitoringData();

  const totalAppsCount = isLoading && applications.length === 0 ? null : applications.length;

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

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 transition-transform duration-200 flex flex-col justify-between font-sans text-slate-700",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
        aria-label="Navigasi utama"
      >
        <div className="min-h-0 flex flex-col">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
            <Link
              href="/"
              onClick={() => onClose?.()}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-sm flex-shrink-0">
                SM
              </div>
              <div className="min-w-0">
                <h1 className="text-xs font-bold text-slate-900 tracking-wider uppercase leading-tight whitespace-nowrap">
                  Sistem Monitoring APTIKA
                </h1>
                <p className="text-[10px] text-slate-400 font-semibold">PROVINSI JAWA BARAT</p>
              </div>
            </Link>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="lg:hidden p-1 text-slate-400 hover:text-slate-600 flex-shrink-0"
                aria-label="Tutup navigasi"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <nav className="p-3 space-y-4 overflow-y-auto flex-1">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <p className="text-[10px] font-bold text-slate-400 px-3 uppercase tracking-wider mb-1.5">
                  {group.title}
                </p>

                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/" && pathname.startsWith(`${item.href}/`));
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => onClose?.()}
                      title={item.name}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-150 group",
                        isActive
                          ? "bg-teal-600 text-white shadow-sm"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            "w-4 h-4 flex-shrink-0",
                            isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600"
                          )}
                        />
                        <span className="truncate">{item.name}</span>
                      </div>

                      {item.badge && (
                        <SidebarBadge
                          variant={isActive ? "active" : (item.badgeVariant ?? "neutral")}
                          className="ml-1 flex-shrink-0"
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

        <div className="p-3 border-t border-slate-200 bg-slate-50/60 flex-shrink-0">
          <div className="flex items-center gap-2.5 p-1.5">
            <div className="w-7 h-7 rounded-full bg-teal-600 text-white font-bold flex items-center justify-center text-[11px] shadow-sm flex-shrink-0">
              {user?.initials || "US"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">{user?.name || "Pengguna"}</p>
              <p className="text-[10px] text-slate-500 truncate">
                {user?.roleLabel || "Operator JDS"}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
