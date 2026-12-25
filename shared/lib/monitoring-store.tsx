"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { apiFetch } from "@/shared/lib/api-client";
import { useAuth } from "@/shared/lib/auth-context";
import {
  shouldPollNow,
  unwrapListResponse,
  countUnreadNotifications,
} from "@/shared/lib/monitoring-helpers";
import type { DepartmentOption } from "@/shared/types/common";

export interface MonitoringNotification {
  id: string;
  title: string;
  opdCode?: string;
  message: string;
  severity: string;
  isRead: boolean;
  timestamp: string;
  targetUrl?: string;
}

export type LayoutMode = "default" | "compact" | "focus";

interface MonitoringDataContextType {
  applications: any[];
  statusEvents: any[];
  notifications: MonitoringNotification[];
  departments: DepartmentOption[];
  unreadCount: number;
  opdCount: number;
  inactiveServiceCount: number;
  sslWarningCount: number;
  lastUpdatedAt: Date | null;
  isLoading: boolean;
  error: string | null;
  autoRefreshEnabled: boolean;
  setAutoRefreshEnabled: (enabled: boolean) => void;
  layoutMode: LayoutMode;
  setLayoutMode: (mode: LayoutMode) => void;
  refreshAll: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
}

const MonitoringDataContext = createContext<MonitoringDataContextType | undefined>(undefined);

const POLL_INTERVAL_MS = 15_000;

function isEventOngoingInactive(rawStatus?: string | null): boolean {
  const s = String(rawStatus || "open").trim().toLowerCase();
  if (s === "resolved" || s === "selesai" || s === "pulih" || s === "online") return false;
  if (s === "suppressed" || s === "maintenance" || s === "pemeliharaan") return false;
  return true;
}

export function MonitoringDataProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [statusEvents, setStatusEvents] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<MonitoringNotification[]>([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefreshEnabled, setAutoRefreshEnabledState] = useState(true);
  const autoRefreshRef = useRef(true);
  const [layoutMode, setLayoutModeState] = useState<LayoutMode>("default");

  useEffect(() => {
    autoRefreshRef.current = autoRefreshEnabled;
  }, [autoRefreshEnabled]);

  useEffect(() => {
    try {
      const savedAuto = window.localStorage.getItem("aptika.autoRefresh");
      if (savedAuto === "false") setAutoRefreshEnabledState(false);
      const savedLayout = window.localStorage.getItem("aptika.layoutMode");
      if (savedLayout === "default" || savedLayout === "compact" || savedLayout === "focus") {
        setLayoutModeState(savedLayout);
      }
    } catch {
      // ignore storage unavailability in restricted browser contexts
    }
  }, []);

  const setAutoRefreshEnabled = useCallback((enabled: boolean) => {
    setAutoRefreshEnabledState(enabled);
    try {
      window.localStorage.setItem("aptika.autoRefresh", String(enabled));
    } catch {
      // ignore storage unavailability
    }
  }, []);

  const setLayoutMode = useCallback((mode: LayoutMode) => {
    setLayoutModeState(mode);
    try {
      window.localStorage.setItem("aptika.layoutMode", mode);
    } catch {
      // ignore storage unavailability
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [appsRaw, eventsRaw, notifsRaw] = await Promise.all([
        apiFetch<any>("/api/applications"),
        apiFetch<any>("/api/incidents"),
        apiFetch<any>("/api/notifications"),
      ]);
      setApplications(unwrapListResponse(appsRaw));
      setStatusEvents(unwrapListResponse(eventsRaw));
      setNotifications(unwrapListResponse<MonitoringNotification>(notifsRaw));
      setLastUpdatedAt(new Date());
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Gagal memuat data monitoring.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" });
      await refreshAll();
    },
    [refreshAll]
  );

  // Initial fetch & window/visibility listeners (independent of autoRefreshEnabled toggling)
  useEffect(() => {
    if (!isAuthenticated) return;
    refreshAll();

    const onVisChange = () => {
      if (document.visibilityState === "visible" && autoRefreshRef.current) refreshAll();
    };
    const onExternalChange = () => refreshAll();

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("appDataChanged", onExternalChange);
    window.addEventListener("incidentDataChanged", onExternalChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("appDataChanged", onExternalChange);
      window.removeEventListener("incidentDataChanged", onExternalChange);
    };
  }, [isAuthenticated, refreshAll]);

  // shortcut: single visibility-aware 15s polling loop instead of SSE/WebSocket to stay resilient behind free-tier proxy idle timeouts; upgrade to SSE if sub-5s push is needed
  useEffect(() => {
    if (!isAuthenticated || !autoRefreshEnabled) return;

    const tick = () => {
      const vis = typeof document !== "undefined" ? document.visibilityState : "visible";
      if (shouldPollNow(vis, isAuthenticated, autoRefreshEnabled)) {
        refreshAll();
      }
    };

    const timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isAuthenticated, autoRefreshEnabled, refreshAll]);

  const unreadCount = useMemo(() => countUnreadNotifications(notifications), [notifications]);

  const departments = useMemo<DepartmentOption[]>(() => {
    const map = new Map<string, DepartmentOption>();
    for (const app of applications) {
      const code = String(app?.department?.code || "").trim().toLowerCase();
      if (!code) continue;
      const existing = map.get(code);
      if (existing) {
        existing.appCount = (existing.appCount || 0) + 1;
      } else {
        map.set(code, {
          id: app.department?.id,
          code,
          name: app.department?.name || code.toUpperCase(),
          appCount: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [applications]);

  const opdCount = departments.length;

  const inactiveServiceCount = useMemo(
    () => statusEvents.filter((ev) => isEventOngoingInactive(ev?.status)).length,
    [statusEvents]
  );

  const sslWarningCount = useMemo(() => {
    const nowMs = Date.now();
    let count = 0;
    for (const app of applications) {
      if (!app?.sslValidTo) continue;
      const diffDays = Math.ceil((new Date(app.sslValidTo).getTime() - nowMs) / 86_400_000);
      if (Number.isFinite(diffDays) && diffDays <= 30) count += 1;
    }
    return count;
  }, [applications]);

  return (
    <MonitoringDataContext.Provider
      value={{
        applications,
        statusEvents,
        notifications,
        departments,
        unreadCount,
        opdCount,
        inactiveServiceCount,
        sslWarningCount,
        lastUpdatedAt,
        isLoading,
        error,
        autoRefreshEnabled,
        setAutoRefreshEnabled,
        layoutMode,
        setLayoutMode,
        refreshAll,
        markNotificationRead,
      }}
    >
      {children}
    </MonitoringDataContext.Provider>
  );
}

export function useMonitoringData() {
  const ctx = useContext(MonitoringDataContext);
  if (!ctx) throw new Error("useMonitoringData harus digunakan di dalam MonitoringDataProvider");
  return ctx;
}
