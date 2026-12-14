import { SuperAdminGuard } from "@/features/auth/SuperAdminGuard";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { AuditTrailView } from "@/features/audit/AuditTrailView";

export default function AuditTrailPage() {
  return (
    <SuperAdminGuard>
      <div className="space-y-4">
        <PageHeader
          title="Audit Trail Aktivitas Sistem"
          subtitle="Riwayat tindakan administratif, perubahan status layanan, dan pembaruan konfigurasi"
          tag="Audit Log"
        />
        <AuditTrailView />
      </div>
    </SuperAdminGuard>
  );
}
