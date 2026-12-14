import { apiFetch } from "@/shared/lib/api-client";
import type { ResponseTimeReportResponse } from "./types";

export async function fetchResponseTimeReport(params: {
  range: "24h" | "7d" | "30d";
  opd?: string;
}): Promise<ResponseTimeReportResponse> {
  const query = new URLSearchParams({ range: params.range });
  if (params.opd && params.opd !== "all") query.set("opd", params.opd);
  return apiFetch<ResponseTimeReportResponse>(`/api/reports/response-time?${query.toString()}`);
}
