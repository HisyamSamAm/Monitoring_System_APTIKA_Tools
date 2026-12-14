"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { apiFetch, clearAuthSession, getAuthToken, setAuthSession } from "@/shared/lib/api-client";
import {
  mapRoleKey,
  roleLabelFor,
  canRoleEditIncidents,
  canRoleManageApps,
  type UserRole,
} from "@/shared/lib/role-utils";

export type { UserRole };

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  roleLabel: string;
  departmentId?: number | null;
  opdCode?: string;
  opdName?: string;
  avatarBg: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isCheckingSession: boolean;
  isLoginModalOpen: boolean;
  setLoginModalOpen: (open: boolean) => void;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  logout: () => void;
  isSuperAdmin: boolean;
  isAdminOpd: boolean;
  isOperator: boolean;
  isExecutive: boolean;
  canManageUsers: boolean;
  canManageSettings: boolean;
  canDeleteApps: boolean;
  canManageApps: (targetOpdCode?: string) => boolean;
  canEditIncidents: (targetOpdCode?: string) => boolean;
  canManageIncidents: (targetOpdCode?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function formatUserProfile(rawUser: any): UserProfile {
  const roleKey = mapRoleKey(rawUser?.roleKey || rawUser?.role?.name || rawUser?.role);
  const name = String(rawUser?.name || "Pengguna");
  const initials =
    rawUser?.initials ||
    name
      .split(" ")
      .filter(Boolean)
      .map((n: string) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() ||
    "US";

  return {
    id: String(rawUser?.id || ""),
    name,
    email: String(rawUser?.email || ""),
    initials,
    role: roleKey,
    roleLabel: roleLabelFor(roleKey),
    departmentId: rawUser?.departmentId ?? null,
    opdCode: rawUser?.opdCode || rawUser?.department?.code || undefined,
    opdName: rawUser?.opdName || rawUser?.department?.name || rawUser?.department || undefined,
    avatarBg: "bg-brand text-white",
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isLoginModalOpen, setLoginModalOpen] = useState(false);

  const verifySession = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setIsCheckingSession(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: any }>("/api/auth/me");
      if (res?.user) {
        const formatted = formatUserProfile(res.user);
        setUser(formatted);
        setAuthSession(token, res.user);
      } else {
        clearAuthSession();
        setUser(null);
      }
    } catch {
      clearAuthSession();
      setUser(null);
    } finally {
      setIsCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
    const handleExpired = () => {
      clearAuthSession();
      setUser(null);
    };
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, [verifySession]);

  const loginWithCredentials = async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: any }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthSession(data.token, data.user);
    setUser(formatUserProfile(data.user));
  };

  const logout = () => {
    clearAuthSession();
    setUser(null);
    setLoginModalOpen(false);
  };

  const isSuperAdmin = user?.role === "super_admin";
  const isAdminOpd = user?.role === "admin_opd";
  const isOperator = user?.role === "operator";
  const isExecutive = user?.role === "executive";

  const canManageUsers = isSuperAdmin;
  const canManageSettings = isSuperAdmin;
  const canDeleteApps = isSuperAdmin;

  const canManageApps = (targetOpdCode?: string) => canRoleManageApps(user, targetOpdCode);
  const canEditIncidents = (targetOpdCode?: string) => canRoleEditIncidents(user, targetOpdCode);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isCheckingSession,
        isLoginModalOpen,
        setLoginModalOpen,
        loginWithCredentials,
        logout,
        isSuperAdmin,
        isAdminOpd,
        isOperator,
        isExecutive,
        canManageUsers,
        canManageSettings,
        canDeleteApps,
        canManageApps,
        canEditIncidents,
        canManageIncidents: canEditIncidents,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus digunakan di dalam AuthProvider");
  return ctx;
}
