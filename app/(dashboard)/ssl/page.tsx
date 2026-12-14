import { PageHeader } from "@/shared/components/ui/PageHeader";
import { SslMonitorView } from "@/features/ssl/SslMonitorView";

export default function SslPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Pemantauan Sertifikat SSL/TLS"
        subtitle="Audit keamanan dan peringatan dini masa berlaku sertifikat HTTPS seluruh domain"
        tag="Keamanan SSL"
      />
      <SslMonitorView />
    </div>
  );
}
