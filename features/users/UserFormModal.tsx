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
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "Email tidak valid";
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-canvas/60">
          <h3 className="text-sm font-bold text-ink">{editingUser ? "Edit Pengguna" : "Tambah Pengguna Baru"}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-ink/40 hover:text-ink hover:bg-border/60 rounded-lg transition"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {submitError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {submitError}
            </div>
          )}
          <div>
            <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">Nama Lengkap *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Mis. Dr. Hendra Wijaya, S.Kom., M.T."
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand",
                errors.name ? "border-red-400" : "border-border"
              )}
            />
            {errors.name && <p className="text-red-500 text-[10px] mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">Email *</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="nama@jabarprov.go.id"
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand",
                errors.email ? "border-red-400" : "border-border"
              )}
            />
            {errors.email && <p className="text-red-500 text-[10px] mt-1">{errors.email}</p>}
          </div>

          <div>
            <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">Username *</label>
            <input
              type="text"
              value={form.username}
              onChange={(e) => setField("username", e.target.value)}
              placeholder="nama.lengkap"
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand",
                errors.username ? "border-red-400" : "border-border"
              )}
            />
            {errors.username && <p className="text-red-500 text-[10px] mt-1">{errors.username}</p>}
          </div>

          <div>
            <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">
              {editingUser ? "Kata Sandi Baru (Opsional)" : "Kata Sandi Awal *"}
            </label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setField("password", e.target.value)}
              placeholder={editingUser ? "Biarkan kosong jika tidak diganti" : "Minimal 8 karakter"}
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand",
                errors.password ? "border-red-400" : "border-border"
              )}
            />
            {errors.password && <p className="text-red-500 text-[10px] mt-1">{errors.password}</p>}
          </div>

          <div>
            <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">Role / Hak Akses</label>
            <div className="relative">
              <select
                value={form.role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRoleKey;
                  const opt = ROLE_OPTIONS.find((o) => o.value === nextRole);
                  setField("role", nextRole);
                  setField("roleLabel", opt?.label || "");
                }}
                className="w-full appearance-none rounded-lg border border-border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand cursor-pointer"
              >
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-2.5 h-3.5 w-3.5 text-ink/40 pointer-events-none" />
            </div>
          </div>

          {(form.role === "admin_opd" || form.role === "executive") && (
            <div>
              <label className="block font-bold text-ink/60 uppercase tracking-wider text-[10px] mb-1.5">Perangkat Daerah (OPD)</label>
              <div className="relative">
                <select
                  value={form.opdCode}
                  onChange={(e) => {
                    const opd = opdOptions.find((o) => o.code === e.target.value);
                    setField("opdCode", e.target.value);
                    setField("opdName", opd?.name || "");
                  }}
                  className="w-full appearance-none rounded-lg border border-border px-3 py-2 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-brand cursor-pointer"
                >
                  <option value="">-- Pilih OPD --</option>
                  {opdOptions.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-2.5 h-3.5 w-3.5 text-ink/40 pointer-events-none" />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="font-bold text-ink/60 uppercase tracking-wider text-[10px]">Status Pengguna</label>
            <button
              type="button"
              onClick={() => setField("isActive", !form.isActive)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                form.isActive
                  ? "bg-emerald-100 border-emerald-200 text-emerald-800"
                  : "bg-slate-100 border-slate-200 text-slate-600"
              )}
            >
              {form.isActive ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
              {form.isActive ? "Aktif" : "Nonaktif"}
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-ink hover:bg-canvas"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand/90 transition disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {isSaving ? "Menyimpan..." : "Simpan Pengguna"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
