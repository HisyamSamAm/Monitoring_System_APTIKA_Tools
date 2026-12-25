export function shouldPollNow(
  visibilityState: string,
  isAuthenticated: boolean,
  autoRefreshEnabled = true
): boolean {
  return isAuthenticated && autoRefreshEnabled && visibilityState === "visible";
}

export function unwrapListResponse<T = any>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.incidents)) return obj.incidents as T[];
  }
  return [];
}

export function countUnreadNotifications(items: Array<{ isRead?: boolean }>): number {
  return items.filter((n) => n && !n.isRead).length;
}
