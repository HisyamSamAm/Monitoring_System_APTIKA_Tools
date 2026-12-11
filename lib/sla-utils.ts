export type SlaStatusKey = "compliant" | "at_risk" | "breached" | "unmeasured";

export function formatSlaDelta(deltaPercent: number | null | undefined): string {
  if (deltaPercent == null || !Number.isFinite(Number(deltaPercent))) {
    return "-";
  }
  const num = Number(deltaPercent);
  const sign = num > 0 ? "+" : "";
  return `${sign}${num.toFixed(2)}%`;
}

export const SLA_STATUS_META: Record<
  SlaStatusKey,
  { label: string; badgeClass: string; description: string }
> = {
  compliant: {
    label: "Sesuai SLA",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    description: "Uptime aktual mencapai atau melampaui Target SLA layanan.",
  },
  at_risk: {
    label: "Mendekati Batas",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    description: "Uptime berada dalam margin 0,50% di bawah Target SLA.",
  },
  breached: {
    label: "Melewati SLA",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
    description: "Uptime berada lebih dari 0,50% di bawah Target SLA.",
  },
  unmeasured: {
    label: "Belum Diukur",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    description: "Belum memiliki sampel pengecekan pada periode ini.",
  },
};
