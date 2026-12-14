import { OpdDetailView } from "@/features/opd/OpdDetailView";

export default function OpdDetailPage({ params }: { params: { code: string } }) {
  return <OpdDetailView opdCode={params.code} />;
}
