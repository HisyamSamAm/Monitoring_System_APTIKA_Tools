import { apiFetch } from "@/shared/lib/api-client";
import type { RoleDefinition, UserAccount } from "./types";

export async function getUsers(params?: {
  searchQuery?: string;
  role?: string;
  isActive?: boolean;
}): Promise<UserAccount[]> {
  try {
    let result = await apiFetch<UserAccount[]>("/api/users");

    if (params?.role && params.role !== "all") {
      result = result.filter((u) => u.role === params.role);
    }
    if (params?.isActive !== undefined) {
      result = result.filter((u) => u.isActive === params.isActive);
    }
    if (params?.searchQuery?.trim()) {
      const q = params.searchQuery.toLowerCase();
      result = result.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.opdName?.toLowerCase().includes(q) ?? false)
      );
    }
    return result;
  } catch (err) {
    console.error("Gagal mengambil data pengguna:", err);
    return [];
  }
}

export async function getRoles(): Promise<RoleDefinition[]> {
  try {
    return await apiFetch<RoleDefinition[]>("/api/roles");
  } catch (err) {
    console.error("Gagal mengambil data role:", err);
    return [];
  }
}

export async function saveUser(
  user: Partial<UserAccount> & { password?: string; departmentId?: number | null }
): Promise<{ success: boolean; userId: string; message?: string }> {
  try {
    const method = user.id ? "PATCH" : "POST";
    const path = user.id ? `/api/users/${encodeURIComponent(user.id)}` : "/api/users";
    const data = await apiFetch<{ id?: string }>(path, {
      method,
      body: JSON.stringify(user),
    });
    return { success: true, userId: String(data?.id || user.id || "") };
  } catch (err: any) {
    console.error("Gagal menyimpan pengguna:", err);
    return { success: false, userId: "", message: err?.message || "Gagal menyimpan pengguna." };
  }
}
