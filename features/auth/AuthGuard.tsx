"use client";

import React, { useState } from "react";
import { Lock, Mail, Loader2 } from "lucide-react";
import { useAuth } from "@/shared/lib/auth-context";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isCheckingSession, loginWithCredentials } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await loginWithCredentials(email, password);
      setPassword("");
    } catch (err: any) {
      setError(err?.message || "Email atau password salah.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCheckingSession) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-canvas text-ink">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md space-y-6 rounded-card border border-subtle bg-surface p-8 shadow-soft">
          <div className="space-y-2 text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand font-mono text-base font-bold text-white shadow-soft">
              AP
            </span>
            <h1 className="text-lg font-bold tracking-tight text-ink">
              Portal Akses Pengguna
            </h1>
            <p className="text-xs text-ink-muted">Monitoring System APTIKA Provinsi Jawa Barat</p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C] dark:border-[#7F1D1D]/60 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-ink">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="nama@jabarprov.go.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-full border border-subtle bg-surface-muted py-2.5 pl-10 pr-4 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-full border border-subtle bg-surface-muted py-2.5 pl-10 pr-4 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90 disabled:opacity-70"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Masuk Sistem
            </button>
          </form>

          <div className="border-t border-hairline pt-4 text-center text-[11px] text-ink-muted">
            Akun dikelola oleh Super Admin APTIKA · Diskominfo Provinsi Jawa Barat
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
