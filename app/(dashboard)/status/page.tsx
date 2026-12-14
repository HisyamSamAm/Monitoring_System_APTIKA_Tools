import { PageHeader } from "@/shared/components/ui/PageHeader";
import { StatusManagementView } from "@/features/status-events/StatusManagementView";

export default function StatusEventsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Status Aktif & Non-Aktif Layanan"
        subtitle="Pantau, kelola, dan perbarui status layanan Aktif dan Non-Aktif per Perangkat Daerah"
        tag="Status Layanan"
      />
      <StatusManagementView />
    </div>
  );
}
