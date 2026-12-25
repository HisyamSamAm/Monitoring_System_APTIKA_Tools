"use client";

import { useState } from "react";
import { Lock, Mail, X, Loader2 } from "lucide-react";
import { useAuth } from "@/shared/lib/auth-context";

export function LoginModal() {
  const { isLoginModalOpen, setLoginModalOpen, loginWithCredentials } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!isLoginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password.trim()) return;

    setIsLoading(true);
    try {
      await loginWithCredentials(email, password);
      setPassword("");
      setLoginModalOpen(false);
    } catch (err: any) {
      setError(err?.message || "Email atau password salah.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Beralih Akun"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-sm"
        onClick={() => setLoginModalOpen(false)}
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-card border border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface-muted px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand font-mono text-xs font-bold text-white shadow-sm">
              AP
            </span>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-ink">Beralih Akun</h3>
              <p className="text-[11px] text-ink-muted">Monitoring System APTIKA Jabar</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLoginModalOpen(false)}
            aria-label="Tutup dialog login"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C] dark:border-[#7F1D1D]/60 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="modal-email" className="block text-xs font-semibold text-ink">
                Alamat Email
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="modal-email"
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
              <label htmlFor="modal-password" className="block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="modal-password"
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
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-2.5 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Masuk Sistem
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
