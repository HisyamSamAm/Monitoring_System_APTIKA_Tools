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
    badgeClass:
      "bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#0F261F] dark:text-[#6EE7B7] dark:border-[#065F46]/50",
    description: "Uptime aktual mencapai atau melampaui Target SLA layanan.",
  },
  at_risk: {
    label: "Mendekati Batas",
    badgeClass:
      "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#291E0E] dark:text-[#FCD34D] dark:border-[#92400E]/50",
    description: "Uptime berada dalam margin 0,50% di bawah Target SLA.",
  },
  breached: {
    label: "Melewati SLA",
    badgeClass:
      "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50",
    description: "Uptime berada lebih dari 0,50% di bawah Target SLA.",
  },
  unmeasured: {
    label: "Belum Diukur",
    badgeClass: "bg-surface-muted text-ink-secondary border-subtle",
    description: "Belum memiliki sampel pengecekan pada periode ini.",
  },
};
