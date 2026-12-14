import { SuperAdminGuard } from "@/features/auth/SuperAdminGuard";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SettingsView } from "@/features/settings/SettingsView";

export default function SettingsPage() {
  return (
    <SuperAdminGuard>
      <div className="space-y-4">
        <PageHeader
          title="Pengaturan Sistem & Retensi"
          subtitle="Konfigurasi akun, kebijakan retensi screenshot/log, interval cek, dan target SLA default"
          tag="Konfigurasi"
        />
        <SettingsView />
      </div>
    </SuperAdminGuard>
  );
}
