export type CanonicalServiceEventStatus = "inactive" | "active" | "maintenance";

export function normalizeServiceEventStatus(rawStatus?: string | null): CanonicalServiceEventStatus {
  const s = String(rawStatus || "open").trim().toLowerCase();
  if (s === "resolved" || s === "selesai" || s === "pulih" || s === "online") {
    return "active";
  }
  if (s === "suppressed" || s === "maintenance" || s === "pemeliharaan") {
    return "maintenance";
  }
  // Legacy DB rows ("open", "active", "investigating", "inactive", "down", "offline") represent ongoing Non-Aktif events
  return "inactive";
}

export const SERVICE_EVENT_STATUS_META: Record<
  CanonicalServiceEventStatus,
  { label: string; badgeClass: string }
> = {
  inactive: {
    label: "Non-Aktif",
    badgeClass: "bg-red-100 text-red-700 border-red-200",
  },
  active: {
    label: "Aktif (Pulih)",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  maintenance: {
    label: "Pemeliharaan",
    badgeClass: "bg-purple-100 text-purple-700 border-purple-200",
  },
};
