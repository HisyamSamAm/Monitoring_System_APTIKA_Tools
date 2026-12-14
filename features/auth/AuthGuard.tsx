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
      <div className="flex h-screen w-full items-center justify-center bg-slate-900 text-white">
        <Loader2 className="h-6 w-6 animate-spin text-brand" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand font-mono text-base font-bold text-white shadow-md">
              SM
            </span>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Portal Akses Pengguna
            </h1>
            <p className="text-xs text-slate-500">Monitoring System APTIKA Provinsi Jawa Barat</p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-600 border border-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="nama@jabarprov.go.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3 text-xs text-slate-900 focus:border-brand focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3 text-xs text-slate-900 focus:border-brand focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-brand py-3 text-xs font-bold text-white shadow-md hover:bg-brand/90 transition-all flex items-center justify-center gap-2 disabled:opacity-70"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Masuk Sistem
            </button>
          </form>

          <div className="border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
            Akun dikelola oleh Super Admin APTIKA · Diskominfo Provinsi Jawa Barat
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
