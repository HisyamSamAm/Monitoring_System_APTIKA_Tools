"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import {
  AlertTriangle,
  Building2,
  Clock,
  Download,
  FileText,
  History,
  LayoutDashboard,
  Search,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Users,
} from "lucide-react";

import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";

interface CommandSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandSearchDialog({ open, onOpenChange }: CommandSearchDialogProps) {
  const router = useRouter();
  const { isSuperAdmin } = useAuth();
  const { applications, departments } = useMonitoringData();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const quickRoutes = useMemo(
    () => [
      { href: "/", label: "Overview Command Center", icon: LayoutDashboard },
      { href: "/applications", label: "Daftar Aplikasi & Uptime", icon: Server },
      { href: "/status", label: "Status Aktif & Non-Aktif", icon: AlertTriangle },
      { href: "/opd", label: "Dashboard Perangkat Daerah", icon: Building2 },
      { href: "/ssl", label: "Sertifikat SSL/TLS", icon: ShieldCheck },
      { href: "/response-time", label: "Response Time & Latensi", icon: Clock },
      { href: "/reports/uptime", label: "Laporan Uptime & SLA", icon: FileText },
      { href: "/reports/export", label: "Ekspor Laporan", icon: Download },
      ...(isSuperAdmin
        ? [
            { href: "/users", label: "User & Role", icon: Users },
            { href: "/integrations", label: "Integrasi WA & Webhook", icon: Share2 },
            { href: "/audit-trail", label: "Audit Trail", icon: History },
            { href: "/settings", label: "Pengaturan Sistem", icon: Settings },
          ]
        : []),
    ],
    [isSuperAdmin]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredRoutes = useMemo(() => {
    if (!normalizedQuery) return quickRoutes;
    return quickRoutes.filter(
      (r) =>
        r.label.toLowerCase().includes(normalizedQuery) ||
        r.href.toLowerCase().includes(normalizedQuery)
    );
  }, [quickRoutes, normalizedQuery]);

  const filteredDepartments = useMemo(() => {
    const matched = normalizedQuery
      ? departments.filter(
          (dept) =>
            dept.name.toLowerCase().includes(normalizedQuery) ||
            dept.code.toLowerCase().includes(normalizedQuery)
        )
      : departments;
    return matched.slice(0, normalizedQuery ? 50 : 12);
  }, [departments, normalizedQuery]);

  const filteredApplications = useMemo(() => {
    const matched = normalizedQuery
      ? applications.filter((app: any) => {
          const hay =
            `${app.name || ""} ${app.url || ""} ${app.department?.name || ""} ${app.department?.code || ""}`.toLowerCase();
          return hay.includes(normalizedQuery);
        })
      : applications;
    return matched.slice(0, normalizedQuery ? 60 : 40);
  }, [applications, normalizedQuery]);

  const hasAnyResult =
    filteredRoutes.length > 0 ||
    filteredDepartments.length > 0 ||
    filteredApplications.length > 0;

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[14%] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-card border border-subtle bg-surface shadow-soft-lg dark:shadow-soft-dark focus:outline-none"
        >
          <Dialog.Title className="sr-only">Pencarian Cepat Layanan &amp; Navigasi</Dialog.Title>
          <Command label="Pencarian cepat" shouldFilter={false} className="flex flex-col">
            <div className="flex items-center gap-3 border-b border-hairline px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <Command.Input
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder="Cari aplikasi, domain, OPD, atau halaman..."
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <kbd className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                Esc
              </kbd>
            </div>

            <Command.List className="max-h-[380px] overflow-y-auto p-2 text-xs">
              {!hasAnyResult && (
                <div className="py-10 text-center text-ink-muted">
                  Tidak ada layanan, OPD, atau halaman yang cocok.
                </div>
              )}

              {filteredRoutes.length > 0 && (
                <Command.Group
                  heading="Navigasi Cepat"
                  className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                >
                  {filteredRoutes.map((route) => {
                    const Icon = route.icon;
                    return (
                      <Command.Item
                        key={route.href}
                        value={route.label}
                        onSelect={() => navigate(route.href)}
                        className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink-secondary aria-selected:bg-surface-muted aria-selected:text-ink"
                      >
                        <Icon className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                        <span className="truncate">{route.label}</span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}

              {filteredDepartments.length > 0 && (
                <Command.Group
                  heading="Perangkat Daerah"
                  className="mt-2 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                >
                  {filteredDepartments.map((dept) => (
                    <Command.Item
                      key={dept.code}
                      value={`${dept.name} ${dept.code}`}
                      onSelect={() => navigate(`/opd/${dept.code}`)}
                      className="mt-0.5 flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-secondary aria-selected:bg-surface-muted aria-selected:text-ink"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Building2
                          className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                          aria-hidden="true"
                        />
                        <span className="truncate">{dept.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                        {dept.appCount ?? 0} app
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {filteredApplications.length > 0 && (
                <Command.Group
                  heading="Layanan Digital"
                  className="mt-2 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                >
                  {filteredApplications.map((app: any) => {
                    const status = String(app.status || "ONLINE").toUpperCase();
                    const isDown = status === "OFFLINE" || status === "CRITICAL";
                    const isWarn = status === "WARNING";
                    return (
                      <Command.Item
                        key={app.id}
                        value={`${app.name || ""} ${app.url || ""} ${app.department?.name || ""}`}
                        onSelect={() => navigate(isDown ? "/status" : "/applications")}
                        className="mt-0.5 flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-ink-secondary aria-selected:bg-surface-muted aria-selected:text-ink"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              isDown
                                ? "bg-status-offline"
                                : isWarn
                                  ? "bg-status-warning"
                                  : "bg-status-online"
                            )}
                          />
                          <span className="truncate font-medium text-ink">{app.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                          {app.lastLatencyMs != null ? `${app.lastLatencyMs} ms` : status}
                        </span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
