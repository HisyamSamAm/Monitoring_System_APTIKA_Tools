import { PageHeader } from "@/shared/components/ui/PageHeader";
import { ResponseTimeView } from "@/features/response-time/ResponseTimeView";

export default function ResponseTimePage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Analisis Response Time"
        subtitle="Tren latensi rata-rata dan P95 seluruh layanan aplikasi berbasis agregasi PostgreSQL"
        tag="Performa Latensi"
      />
      <ResponseTimeView />
    </div>
  );
}
