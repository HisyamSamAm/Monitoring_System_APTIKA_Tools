import { PageHeader } from "@/shared/components/ui/PageHeader";
import { UptimeReportView } from "@/features/reports/UptimeReportView";

export default function UptimeReportPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Laporan Uptime & Kepatuhan SLA"
        subtitle="Evaluasi persentase ketersediaan aktual dan selisih terhadap target SLA per layanan"
        tag="Laporan SLA"
      />
      <UptimeReportView />
    </div>
  );
}
