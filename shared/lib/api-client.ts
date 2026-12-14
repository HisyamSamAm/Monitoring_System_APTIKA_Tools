const DEFAULT_API_URL = "http://localhost:3001";

export function getApiBaseUrl(): string {
  return (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL) || DEFAULT_API_URL;
}

export function getAuthToken(): string | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    return sessionStorage.getItem("token");
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: unknown): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("user", JSON.stringify(user));
  } catch {
    // ignore storage errors in restricted environments
  }
}

export function clearAuthSession(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };

  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url =
    path.startsWith("http://") || path.startsWith("https://")
      ? path
      : `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  const res = await fetch(url, { ...init, headers });

  const isJson = res.headers?.get?.("content-type")?.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (res.status === 401) {
    clearAuthSession();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("auth:expired"));
    }
    const msg =
      (payload && typeof payload === "object" && (payload.message || payload.error)) ||
      "Sesi berakhir (401). Silakan login kembali.";
    throw new ApiError(String(msg), 401);
  }

  if (!res.ok) {
    const msg =
      (payload && typeof payload === "object" && (payload.message || payload.error)) ||
      `Permintaan gagal (HTTP ${res.status})`;
    throw new ApiError(String(msg), res.status);
  }

  return payload as T;
}
