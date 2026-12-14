import { PageHeader } from "@/shared/components/ui/PageHeader";
import { DisruptionReportView } from "@/features/reports/DisruptionReportView";

export default function DisruptionReportPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Laporan Status Non-Aktif & Pemulihan"
        subtitle="Klasifikasi penyebab, tren bulanan, dan rekap historis layanan Non-Aktif"
        tag="Laporan Non-Aktif"
      />
      <DisruptionReportView />
    </div>
  );
}
