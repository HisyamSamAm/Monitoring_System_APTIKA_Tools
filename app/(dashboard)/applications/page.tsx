"use client";

import { Activity } from "lucide-react";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { UptimeList } from "@/features/applications/UptimeList";

export default function ApplicationsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Daftar Aplikasi & Uptime"
        subtitle="Pemantauan ketersediaan 30-hari, ping response time, dan validitas SSL per layanan"
        icon={Activity}
        tag="Status Layanan"
      />
      <UptimeList />
    </div>
  );
}
