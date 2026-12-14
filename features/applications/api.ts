import { apiFetch } from "@/shared/lib/api-client";
import { unwrapListResponse } from "@/shared/lib/monitoring-helpers";
import type { DepartmentOption } from "@/shared/types/common";
import type { ApplicationRecord } from "./types";

export async function fetchDepartments(): Promise<DepartmentOption[]> {
  const res = await apiFetch<DepartmentOption[]>("/api/departments");
  return unwrapListResponse<DepartmentOption>(res);
}

export async function fetchApplicationsByOpd(opdCode: string): Promise<ApplicationRecord[]> {
  const res = await apiFetch<any>(`/api/applications?opd=${encodeURIComponent(opdCode)}`);
  return unwrapListResponse<ApplicationRecord>(res);
}

export async function createApplication(payload: Record<string, unknown>) {
  return apiFetch("/api/applications", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateApplication(id: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/applications/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteApplication(id: string) {
  return apiFetch(`/api/applications/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
