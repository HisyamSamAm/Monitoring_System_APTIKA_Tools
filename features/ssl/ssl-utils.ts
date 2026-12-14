export type SslHealthStatus = "valid" | "expiring" | "expired" | "unknown";

export interface SslInfo {
  status: SslHealthStatus;
  daysLeft: number | null;
}

export function computeSslInfo(
  sslValidTo: string | Date | null | undefined,
  nowMs: number = Date.now()
): SslInfo {
  if (!sslValidTo) return { status: "unknown", daysLeft: null };
  const validToMs = new Date(sslValidTo).getTime();
  if (Number.isNaN(validToMs)) return { status: "unknown", daysLeft: null };

  const daysLeft = Math.ceil((validToMs - nowMs) / 86_400_000);
  if (daysLeft < 0) return { status: "expired", daysLeft };
  if (daysLeft <= 30) return { status: "expiring", daysLeft };
  return { status: "valid", daysLeft };
}
