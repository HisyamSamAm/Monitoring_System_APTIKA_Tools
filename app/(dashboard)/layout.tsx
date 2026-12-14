"use client";

import React from "react";
import { MonitoringDataProvider } from "@/shared/lib/monitoring-store";
import { DashboardShell } from "@/shared/components/layout/DashboardShell";
import { LoginModal } from "@/features/auth/LoginModal";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <MonitoringDataProvider>
      <DashboardShell>{children}</DashboardShell>
      <LoginModal />
    </MonitoringDataProvider>
  );
}
