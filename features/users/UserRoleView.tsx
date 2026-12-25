"use client";

import { useState, useMemo, useEffect } from "react";
import { Users, Search, Plus, Edit2, UserX, UserCheck } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { useMonitoringData } from "@/shared/lib/monitoring-store";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { getUsers, getRoles, saveUser } from "./api";
import type { UserAccount, RoleDefinition, UserFormData } from "./types";
import { ROLE_OPTIONS, UserFormModal } from "./UserFormModal";

type ActiveTab = "pengguna" | "role";

const ROLE_BADGE: Record<string, string> = {
  super_admin:
    "bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-[#211936] dark:text-[#C4B5FD] dark:border-[#5B21B6]/50",
  admin_opd: "bg-brand/10 text-brand border-brand/25",
  operator: "bg-surface-muted text-ink-secondary border-subtle",
  executive:
    "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#291E0E] dark:text-[#FCD34D] dark:border-[#92400E]/50",
};

function RoleCard({ role }: { role: RoleDefinition }) {
  return (
    <div className="space-y-3 rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-ink">{role.name}</h4>
          <p className="mt-0.5 text-[11px] text-ink-muted">{role.scopeDescription}</p>
        </div>
        <span className="whitespace-nowrap rounded-full border border-subtle bg-surface-muted px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
          {role.userCount} pengguna
        </span>
      </div>
      <p className="text-xs leading-relaxed text-ink-secondary">{role.description}</p>
      <div>
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
          Hak Akses:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {role.permissions.map((p) => (
            <span
              key={p}
              className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-semibold text-brand"
            >
              {p}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UserRoleView() {
  const { departments } = useMonitoringData();
  const [activeTab, setActiveTab] = useState<ActiveTab>("pengguna");
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [formModal, setFormModal] = useState<{ open: boolean; user: UserAccount | null }>({
    open: false,
    user: null,
  });

  useEffect(() => {
    getUsers().then((data) => setUsers(data || []));
    getRoles().then((data) => setRoles(data || []));
  }, []);

  const filtered = useMemo(() => {
    let result = users || [];
    if (roleFilter !== "all") result = result.filter((u) => u.role === roleFilter);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.opdName?.toLowerCase().includes(q) ?? false)
      );
    }
    return result;
  }, [users, roleFilter, searchQuery]);

  const handleSave = async (data: UserFormData) => {
    const payload: Partial<UserAccount> & { password?: string } = { ...data };
    if (!payload.password) delete payload.password;
    const res = await saveUser(payload);
    if (!res.success) {
      throw new Error(res.message || "Gagal menyimpan pengguna.");
    }
    const refreshed = await getUsers();
    setUsers(refreshed || []);
  };

  const handleToggleActive = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (target) {
      await saveUser({ id, isActive: !target.isActive });
      const refreshed = await getUsers();
      setUsers(refreshed || []);
    }
  };

  const TABS = [
    { k: "pengguna" as ActiveTab, l: "Daftar Pengguna", count: users.length },
    { k: "role" as ActiveTab, l: "Manajemen Role" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex w-fit items-center gap-1 rounded-full border border-hairline bg-surface p-1 shadow-soft dark:border-subtle">
        {TABS.map((tab) => (
          <button
            key={tab.k}
            type="button"
            onClick={() => setActiveTab(tab.k)}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
              activeTab === tab.k
                ? "bg-brand text-white shadow-sm"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {tab.l}
            {tab.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  activeTab === tab.k
                    ? "bg-white/20 text-white"
                    : "bg-surface-muted text-ink-secondary"
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {activeTab === "pengguna" && (
        <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
          <div className="flex flex-wrap items-center gap-3 border-b border-hairline p-4 sm:px-5">
            <div className="relative min-w-[180px] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                placeholder="Cari nama, email, OPD..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full border border-subtle bg-surface-muted py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div className="relative">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="cursor-pointer rounded-full border border-subtle bg-surface-muted px-3.5 py-1.5 text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
              >
                <option value="all">Semua Role</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setFormModal({ open: true, user: null })}
              className="ml-auto inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-soft transition hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Pengguna
            </button>
          </div>

          {filtered.length === 0 ? (
            <EmptyState className="m-5" title="Tidak ada pengguna ditemukan" icon={Users} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-surface-muted/60">
                    {["Pengguna", "Role", "OPD / Lingkup", "Login Terakhir", "Status", "Aksi"].map(
                      (h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-ink-muted"
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filtered.map((user) => (
                    <tr key={user.id} className="transition-colors hover:bg-surface-muted/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold",
                              user.avatarBg || "bg-brand text-white"
                            )}
                          >
                            {user.name
                              .split(" ")
                              .map((w: string) => w[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </span>
                          <div>
                            <p className="font-semibold text-ink">{user.name}</p>
                            <p className="font-mono text-[10px] text-ink-muted">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                            ROLE_BADGE[user.role] ||
                              "border-subtle bg-surface-muted text-ink-secondary"
                          )}
                        >
                          {user.roleLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {user.opdCode ? `${user.opdCode} — ${user.opdName}` : "Lintas OPD"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-ink-muted">
                        {user.lastLoginAt}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                            user.isActive
                              ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D] dark:border-[#065F46]/50 dark:bg-[#0F261F] dark:text-[#6EE7B7]"
                              : "border-subtle bg-surface-muted text-ink-muted"
                          )}
                        >
                          {user.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFormModal({ open: true, user })}
                            className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-ink transition hover:bg-surface"
                          >
                            <Edit2 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(user.id)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                              user.isActive
                                ? "border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] dark:border-[#7F1D1D]/50 dark:text-[#FCA5A5] dark:hover:bg-[#2A1418]"
                                : "border-[#BBF7D0] text-[#15803D] hover:bg-[#ECFDF5] dark:border-[#065F46]/50 dark:text-[#6EE7B7] dark:hover:bg-[#0F261F]"
                            )}
                          >
                            {user.isActive ? (
                              <>
                                <UserX className="h-3 w-3" />
                                Nonaktifkan
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3 w-3" />
                                Aktifkan
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-hairline px-5 py-3 text-[11px] text-ink-muted">
            Menampilkan {filtered.length} dari {users.length} pengguna terdaftar
          </div>
        </div>
      )}

      {activeTab === "role" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {roles.map((role) => (
            <RoleCard key={role.key} role={role} />
          ))}
        </div>
      )}

      {formModal.open && (
        <UserFormModal
          editingUser={formModal.user}
          opdOptions={departments}
          onClose={() => setFormModal({ open: false, user: null })}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
