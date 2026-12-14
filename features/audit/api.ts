import { apiFetch } from "@/shared/lib/api-client";
import type { LiveAuditLog } from "./types";

export async function fetchAuditLogs(): Promise<LiveAuditLog[]> {
  const data = await apiFetch<LiveAuditLog[]>("/api/audit-logs");
  return Array.isArray(data) ? data : [];
}
