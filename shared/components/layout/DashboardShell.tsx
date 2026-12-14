"use client";

import React, { useState } from "react";
import { MonitoringSidebar } from "@/shared/components/layout/MonitoringSidebar";
import { MonitoringHeader } from "@/shared/components/layout/MonitoringHeader";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-canvas">
      <MonitoringSidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="lg:pl-64 flex flex-col min-h-dvh">
        <MonitoringHeader onOpenSidebar={() => setSidebarOpen(true)} />

        <main className="flex-1 p-4 sm:p-5 space-y-4 md:space-y-6">{children}</main>

        <footer className="border-t border-border px-5 py-3 text-center text-[11px] text-ink/35">
          © 2026 Dinas Komunikasi dan Informatika Provinsi Jawa Barat · Monitoring System APTIKA v2.0
        </footer>
      </div>
    </div>
  );
}
