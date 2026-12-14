import { apiFetch } from "@/shared/lib/api-client";
import type { DisruptionReportResponse, UptimeReportResponse } from "./types";

export async function fetchUptimeReport(params: {
  days: 7 | 30 | 90;
  opd?: string;
  slaStatus?: string;
  search?: string;
}): Promise<UptimeReportResponse> {
  const query = new URLSearchParams({ days: String(params.days) });
  if (params.opd && params.opd !== "all") query.set("opd", params.opd);
  if (params.slaStatus && params.slaStatus !== "all") query.set("slaStatus", params.slaStatus);
  if (params.search?.trim()) query.set("search", params.search.trim());
  return apiFetch<UptimeReportResponse>(`/api/reports/uptime?${query.toString()}`);
}

export async function fetchDisruptionsReport(params: {
  months: number;
  opd?: string;
}): Promise<DisruptionReportResponse> {
  const query = new URLSearchParams({ months: String(params.months) });
  if (params.opd && params.opd !== "all") query.set("opd", params.opd);
  return apiFetch<DisruptionReportResponse>(`/api/reports/disruptions?${query.toString()}`);
}
