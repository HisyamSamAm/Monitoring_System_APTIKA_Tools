"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useAuth } from "@/shared/lib/auth-context";

export function SuperAdminGuard({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin } = useAuth();

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center rounded-card border border-subtle bg-surface p-8 text-center shadow-soft">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFBEB] text-[#D97706] dark:bg-[#291E0E] dark:text-[#FCD34D]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-ink">Akses Terbatas — Khusus Super Admin APTIKA</h2>
        <p className="mt-1 max-w-md text-xs text-ink-muted">
          Halaman administrasi ini hanya dapat diakses oleh akun dengan peran Super Admin APTIKA.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Kembali ke Dashboard
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
