"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  shouldPollNow,
  unwrapListResponse,
  countUnreadNotifications,
} from "@/lib/monitoring-helpers";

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

interface MonitoringDataContextType {
  applications: any[];
  statusEvents: any[];
  notifications: MonitoringNotification[];
  unreadCount: number;
  opdCount: number;
  lastUpdatedAt: Date | null;
  isLoading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
}

const MonitoringDataContext = createContext<MonitoringDataContextType | undefined>(undefined);

const POLL_INTERVAL_MS = 15_000;

export function MonitoringDataProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [statusEvents, setStatusEvents] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<MonitoringNotification[]>([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  // shortcut: single visibility-aware 15s polling loop instead of SSE/WebSocket to stay resilient behind free-tier proxy idle timeouts; upgrade to SSE if sub-5s push is needed
  useEffect(() => {
    if (!isAuthenticated) return;
    refreshAll();

    const tick = () => {
      const vis = typeof document !== "undefined" ? document.visibilityState : "visible";
      if (shouldPollNow(vis, isAuthenticated)) {
        refreshAll();
      }
    };

    const timer = setInterval(tick, POLL_INTERVAL_MS);
    const onVisChange = () => {
      if (document.visibilityState === "visible") refreshAll();
    };
    const onExternalChange = () => refreshAll();

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("appDataChanged", onExternalChange);
    window.addEventListener("incidentDataChanged", onExternalChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("appDataChanged", onExternalChange);
      window.removeEventListener("incidentDataChanged", onExternalChange);
    };
  }, [isAuthenticated, refreshAll]);

  const unreadCount = useMemo(() => countUnreadNotifications(notifications), [notifications]);
  const opdCount = useMemo(() => {
    const codes = new Set<string>();
    applications.forEach((a) => {
      if (a?.department?.code) codes.add(String(a.department.code).toLowerCase());
    });
    return codes.size;
  }, [applications]);

  return (
    <MonitoringDataContext.Provider
      value={{
        applications,
        statusEvents,
        notifications,
        unreadCount,
        opdCount,
        lastUpdatedAt,
        isLoading,
        error,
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
