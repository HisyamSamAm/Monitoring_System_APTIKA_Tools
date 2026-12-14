import { PageHeader } from "@/shared/components/ui/PageHeader";
import { OpdSummaryGrid } from "@/features/opd/OpdSummaryGrid";

export default function OpdPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard Perangkat Daerah (OPD)"
        subtitle="Pemantauan kinerja sistem per instansi Pemerintah Provinsi Jawa Barat"
        tag="Per OPD"
      />
      <OpdSummaryGrid />
    </div>
  );
}
