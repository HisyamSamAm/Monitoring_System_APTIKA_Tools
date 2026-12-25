export type CanonicalServiceEventStatus = "inactive" | "active" | "maintenance";

export function normalizeServiceEventStatus(
  rawStatus?: string | null
): CanonicalServiceEventStatus {
  const s = String(rawStatus || "open").trim().toLowerCase();
  if (s === "resolved" || s === "selesai" || s === "pulih" || s === "online") {
    return "active";
  }
  if (s === "suppressed" || s === "maintenance" || s === "pemeliharaan") {
    return "maintenance";
  }
  return "inactive";
}

export const SERVICE_EVENT_STATUS_META: Record<
  CanonicalServiceEventStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  inactive: {
    label: "Non-Aktif",
    badgeClass:
      "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50",
    dotClass: "bg-[#DC2626] dark:bg-[#EF4444]",
  },
  active: {
    label: "Aktif (Pulih)",
    badgeClass:
      "bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#0F261F] dark:text-[#6EE7B7] dark:border-[#065F46]/50",
    dotClass: "bg-[#16A34A] dark:bg-[#22C55E]",
  },
  maintenance: {
    label: "Pemeliharaan",
    badgeClass:
      "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-[#211936] dark:text-[#C4B5FD] dark:border-[#5B21B6]/50",
    dotClass: "bg-[#7C3AED] dark:bg-[#A78BFA]",
  },
};

const OPD_MONOGRAM_TONES = [
  "bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#1E3A8A]/45 dark:text-[#93C5FD]",
  "bg-[#DCFCE7] text-[#15803D] dark:bg-[#14532D]/45 dark:text-[#86EFAC]",
  "bg-[#FEF3C7] text-[#92400E] dark:bg-[#78350F]/45 dark:text-[#FCD34D]",
  "bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#4C1D95]/45 dark:text-[#C4B5FD]",
  "bg-[#FCE7F3] text-[#BE185D] dark:bg-[#831843]/45 dark:text-[#F9A8D4]",
  "bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0C4A6E]/45 dark:text-[#7DD3FC]",
];

export function getOpdMonogram(label?: string | null): { initials: string; toneClass: string } {
  const cleaned = String(label || "JB")
    .replace(/^(Dinas|Badan|Biro|Sekretariat|Inspektorat|RSUD)\s+/i, "")
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleaned.slice(0, 2).toUpperCase() || "JB";
  let hash = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) % 997;
  }
  const toneClass = OPD_MONOGRAM_TONES[hash % OPD_MONOGRAM_TONES.length];
  return { initials, toneClass };
}

export function extractDomainLabel(url?: string | null): string {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return url.replace(/^https?:\/\//i, "").split("/")[0] || "";
  }
}
