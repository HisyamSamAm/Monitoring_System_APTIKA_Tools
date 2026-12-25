"use client";

import React, { useState } from "react";
import { MonitoringSidebar } from "@/shared/components/layout/MonitoringSidebar";
import { MonitoringHeader } from "@/shared/components/layout/MonitoringHeader";
import { CommandSearchDialog } from "@/shared/components/layout/CommandSearchDialog";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { cn } from "@/shared/lib/utils";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isCommandOpen, setCommandOpen] = useState(false);
  const { layoutMode } = useMonitoringData();

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <MonitoringHeader
        onOpenSidebar={() => setSidebarOpen(true)}
        onOpenCommand={() => setCommandOpen(true)}
      />

      <MonitoringSidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />
      <CommandSearchDialog open={isCommandOpen} onOpenChange={setCommandOpen} />

      <div
        className={cn(
          "mx-auto flex min-h-[calc(100dvh-68px)] max-w-[1440px] flex-col transition-all duration-200",
          layoutMode === "focus" ? "lg:pl-7" : "lg:pl-[88px]"
        )}
      >
        <main
          className={cn(
            "flex-1 px-4 pb-8 pt-2 sm:px-6 lg:pr-7",
            layoutMode === "compact" ? "space-y-3" : "space-y-5"
          )}
        >
          {children}
        </main>

        <footer className="border-t border-hairline px-6 py-4 text-center text-[11px] text-ink-muted">
          © 2026 Dinas Komunikasi dan Informatika Provinsi Jawa Barat · Monitoring System APTIKA
        </footer>
      </div>
    </div>
  );
}
