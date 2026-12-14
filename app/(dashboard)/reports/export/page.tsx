import { PageHeader } from "@/shared/components/ui/PageHeader";
import { ExportReportView } from "@/features/reports/ExportReportView";

export default function ExportReportPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Ekspor Laporan Monitoring"
        subtitle="Unduh laporan Uptime SLA, Status Aktif & Non-Aktif, serta Audit SSL dalam PDF, Excel, atau CSV"
        tag="Ekspor Data"
      />
      <ExportReportView />
    </div>
  );
}
