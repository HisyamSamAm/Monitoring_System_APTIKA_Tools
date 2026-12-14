import { SuperAdminGuard } from "@/features/auth/SuperAdminGuard";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { IntegrationsView } from "@/features/integrations/IntegrationsView";

export default function IntegrationsPage() {
  return (
    <SuperAdminGuard>
      <div className="space-y-4">
        <PageHeader
          title="Integrasi Notifikasi & Gateway"
          subtitle="Status gateway WhatsApp Bot Baileys serta utilitas uji koneksi SMTP dan Webhook"
          tag="Integrasi"
        />
        <IntegrationsView />
      </div>
    </SuperAdminGuard>
  );
}
