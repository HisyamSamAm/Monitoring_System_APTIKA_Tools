"use client";

import { useState } from "react";
import { UserX, UserCheck, ChevronDown, X, Loader2, CheckCircle2 } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import type { DepartmentOption } from "@/shared/types/common";
import type { UserAccount, UserFormData, UserRoleKey } from "./types";

export const ROLE_OPTIONS: Array<{ value: UserRoleKey; label: string }> = [
  { value: "super_admin", label: "Super Admin" },
  { value: "admin_opd", label: "Admin Perangkat Daerah (OPD)" },
  { value: "operator", label: "Operator / Viewer" },
  { value: "executive", label: "Eksekutif (Executive Viewer)" },
];

const INITIAL_FORM: UserFormData = {
  name: "",
  email: "",
  username: "",
  password: "",
  role: "operator",
  roleLabel: "Operator",
  opdCode: "",
  opdName: "",
  isActive: true,
};

export interface UserFormModalProps {
  editingUser: UserAccount | null;
  opdOptions: DepartmentOption[];
  onClose: () => void;
  onSave: (data: UserFormData) => Promise<void>;
}

export function UserFormModal({ editingUser, opdOptions, onClose, onSave }: UserFormModalProps) {
  const [form, setForm] = useState<UserFormData>(
    editingUser
      ? {
          id: editingUser.id,
          name: editingUser.name,
          email: editingUser.email,
          username: editingUser.username,
          password: "",
          role: editingUser.role,
          roleLabel: editingUser.roleLabel,
          opdCode: editingUser.opdCode || "",
          opdName: editingUser.opdName || "",
          isActive: editingUser.isActive,
        }
      : INITIAL_FORM
  );
  const [errors, setErrors] = useState<Partial<Record<keyof UserFormData, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const validate = () => {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = "Nama wajib diisi";
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = "Email tidak valid";
    if (!form.username.trim()) e.username = "Username wajib diisi";
    if (!editingUser && form.password.trim().length < 8) {
      e.password = "Kata sandi awal minimal 8 karakter";
    }
    if (editingUser && form.password.trim() && form.password.trim().length < 8) {
      e.password = "Kata sandi baru minimal 8 karakter";
    }
    return e;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setIsSaving(true);
    setSubmitError(null);
    try {
      await onSave(form);
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || "Gagal menyimpan pengguna.");
    } finally {
      setIsSaving(false);
    }
  };

  const setField = <K extends keyof UserFormData>(key: K, value: UserFormData[K]) => {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => {
      const n = { ...p };
      delete n[key];
      return n;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-card border border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface-muted px-5 py-3.5">
          <h3 className="text-sm font-bold text-ink">
            {editingUser ? "Edit Pengguna" : "Tambah Pengguna Baru"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface hover:text-ink"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          {submitError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C] dark:border-[#7F1D1D]/50 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
              {submitError}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Nama Lengkap *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Mis. Dr. Hendra Wijaya, S.Kom., M.T."
              className={cn(
                "w-full rounded-xl border bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand",
                errors.name ? "border-status-offline" : "border-subtle"
              )}
            />
            {errors.name && <p className="mt-1 text-[10px] text-status-offline">{errors.name}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Email *
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="nama@jabarprov.go.id"
              className={cn(
                "w-full rounded-xl border bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand",
                errors.email ? "border-status-offline" : "border-subtle"
              )}
            />
            {errors.email && <p className="mt-1 text-[10px] text-status-offline">{errors.email}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Username *
            </label>
            <input
              type="text"
              value={form.username}
              onChange={(e) => setField("username", e.target.value)}
              placeholder="nama.lengkap"
              className={cn(
                "w-full rounded-xl border bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand",
                errors.username ? "border-status-offline" : "border-subtle"
              )}
            />
            {errors.username && (
              <p className="mt-1 text-[10px] text-status-offline">{errors.username}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              {editingUser ? "Kata Sandi Baru (Opsional)" : "Kata Sandi Awal *"}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setField("password", e.target.value)}
              placeholder={
                editingUser ? "Biarkan kosong jika tidak diganti" : "Minimal 8 karakter"
              }
              className={cn(
                "w-full rounded-xl border bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand",
                errors.password ? "border-status-offline" : "border-subtle"
              )}
            />
            {errors.password && (
              <p className="mt-1 text-[10px] text-status-offline">{errors.password}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Role / Hak Akses
            </label>
            <div className="relative">
              <select
                value={form.role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRoleKey;
                  const opt = ROLE_OPTIONS.find((o) => o.value === nextRole);
                  setField("role", nextRole);
                  setField("roleLabel", opt?.label || "");
                }}
                className="w-full cursor-pointer appearance-none rounded-xl border border-subtle bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand"
              >
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            </div>
          </div>

          {(form.role === "admin_opd" || form.role === "executive") && (
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Perangkat Daerah (OPD)
              </label>
              <div className="relative">
                <select
                  value={form.opdCode}
                  onChange={(e) => {
                    const opd = opdOptions.find((o) => o.code === e.target.value);
                    setField("opdCode", e.target.value);
                    setField("opdName", opd?.name || "");
                  }}
                  className="w-full cursor-pointer appearance-none rounded-xl border border-subtle bg-surface-muted px-3 py-2 text-xs text-ink focus:bg-surface focus:outline-none focus:ring-1 focus:ring-brand"
                >
                  <option value="">-- Pilih OPD --</option>
                  {opdOptions.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Status Pengguna
            </label>
            <button
              type="button"
              onClick={() => setField("isActive", !form.isActive)}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                form.isActive
                  ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D] dark:border-[#065F46]/50 dark:bg-[#0F261F] dark:text-[#6EE7B7]"
                  : "border-subtle bg-surface-muted text-ink-secondary"
              )}
            >
              {form.isActive ? (
                <UserCheck className="h-3.5 w-3.5" />
              ) : (
                <UserX className="h-3.5 w-3.5" />
              )}
              {form.isActive ? "Aktif" : "Nonaktif"}
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-hairline pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-subtle bg-surface-muted px-4 py-2 text-xs font-semibold text-ink hover:bg-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {isSaving ? "Menyimpan..." : "Simpan Pengguna"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
