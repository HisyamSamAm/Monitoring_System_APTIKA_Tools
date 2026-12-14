import { apiFetch } from "@/shared/lib/api-client";
import type { RetentionSettings } from "./types";

export function fetchRetentionSettings(): Promise<RetentionSettings> {
  return apiFetch<RetentionSettings>("/api/settings/retention");
}

export function updateRetentionSettings(payload: RetentionSettings): Promise<RetentionSettings> {
  return apiFetch<RetentionSettings>("/api/settings/retention", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
