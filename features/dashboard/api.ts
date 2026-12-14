import { apiFetch } from "@/shared/lib/api-client";
import type { TrendPoint } from "./types";

export async function fetchStatusTrend(days: 7 | 30): Promise<TrendPoint[]> {
  const res = await apiFetch<{ points: TrendPoint[] }>(`/api/reports/trend?days=${days}`);
  return Array.isArray(res?.points) ? res.points : [];
}
