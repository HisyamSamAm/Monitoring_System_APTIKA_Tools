import { PageHeader } from "@/shared/components/ui/PageHeader";
import { NotificationsView } from "@/features/notifications/NotificationsView";

export default function NotificationsPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Pusat Notifikasi"
        subtitle="Pemberitahuan perubahan status layanan Aktif & Non-Aktif secara real-time"
        tag="Notifikasi"
      />
      <NotificationsView />
    </div>
  );
}
