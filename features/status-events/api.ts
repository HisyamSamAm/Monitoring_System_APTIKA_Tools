import { apiFetch } from "@/shared/lib/api-client";
import type { ApiEventStatus } from "./types";

export async function updateServiceEventStatus(
  id: string,
  payload: { status: ApiEventStatus; note?: string }
) {
  return apiFetch(`/api/status-events/${encodeURIComponent(id)}/status`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
