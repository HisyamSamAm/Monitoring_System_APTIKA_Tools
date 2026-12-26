"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  Activity,
  Eye,
  EyeOff,
  LayoutGrid,
  Loader2,
  Lock,
  Mail,
  Moon,
  Palette,
  Sun,
} from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { LoginBackdrop } from "./LoginBackdrop";

interface LoginScreenProps {
  onLogin: (email: string, password: string) => Promise<void>;
}

const APTIKA_HIGHLIGHTS = [
  {
    icon: LayoutGrid,
    title: "Pantauan 329+ Layanan & OPD",
    desc: "Monitoring uptime, latensi P95, dan masa berlaku sertifikat SSL/TLS secara berkala.",
  },
  {
    icon: Activity,
    title: "Inspeksi Screenshot & Status WIB",
    desc: "Deteksi otomatis layanan Non-Aktif lengkap dengan arsip tangkapan layar dan kronologi.",
  },
  {
    icon: Palette,
    title: "Dual-Mode NOC Light & Dark",
    desc: "Antarmuka ergonomis untuk operasional harian dan layar ruang pemantauan 24 jam.",
  },
];

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastPosRef = useRef({ x: -999, y: -999 });

  useEffect(() => {
    setMounted(true);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = overlayRef.current;
      if (!el) return;
      el.style.setProperty("--spot-x", `${lastPosRef.current.x}px`);
      el.style.setProperty("--spot-y", `${lastPosRef.current.y}px`);
      if (el.dataset.active !== "true") {
        el.dataset.active = "true";
      }
    });
  };

  const handlePointerLeave = () => {
    const el = overlayRef.current;
    if (!el) return;
    el.dataset.active = "false";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
      setPassword("");
    } catch (err: any) {
      setError(err?.message || "Email atau kata sandi salah.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-canvas text-ink"
    >
      <LoginBackdrop overlayRef={overlayRef} />

      {/* Minimal Top Bar: Brand Anchor + Theme Toggle */}
      <header className="relative z-20 flex items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink font-mono text-xs font-bold text-surface shadow-soft dark:bg-brand dark:text-white">
            AP
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-ink">APTIKA Monitor</p>
            <p className="text-[11px] text-ink-muted">Diskominfo Provinsi Jawa Barat</p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Pilih tema tampilan"
          className="flex items-center gap-1 rounded-full border border-subtle bg-surface/90 p-1 shadow-soft backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setTheme("light")}
            aria-label="Mode Terang"
            aria-pressed={!isDark}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              !isDark
                ? "bg-ink text-surface shadow-sm"
                : "text-ink-muted hover:bg-surface-muted hover:text-ink"
            )}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            aria-label="Mode Gelap"
            aria-pressed={isDark}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              isDark
                ? "bg-brand text-white shadow-sm"
                : "text-ink-muted hover:bg-surface-muted hover:text-ink"
            )}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Centered Split 2-Column Floating Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-6">
        <div className="grid w-full max-w-[840px] grid-cols-1 overflow-hidden rounded-card border border-subtle bg-surface/95 shadow-soft-lg backdrop-blur-md dark:bg-surface/95 dark:shadow-soft-dark md:grid-cols-2 md:divide-x md:divide-hairline">
          {/* Left Column: Authentication Form */}
          <div className="flex flex-col justify-center p-7 sm:p-10">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Masuk ke Portal</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                Selamat datang kembali. Masukkan kredensial akun APTIKA Anda untuk melanjutkan.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] dark:border-[#7F1D1D]/60 dark:bg-[#2A1418] dark:text-[#FCA5A5]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-ink">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@jabarprov.go.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-subtle bg-surface-muted/60 py-2.5 pl-10 pr-3.5 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/25"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="text-xs font-semibold text-ink">
                    Kata Sandi
                  </label>
                  <span className="text-[11px] text-ink-muted">Lupa sandi? Hubungi Super Admin</span>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-subtle bg-surface-muted/60 py-2.5 pl-10 pr-10 text-xs text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword}
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-2.5 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-surface dark:bg-brand"
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                )}
                {isSubmitting ? "Memverifikasi..." : "Masuk Sistem"}
              </button>
            </form>

            <p className="mt-6 text-center text-[11px] text-ink-muted">
              Akses terbatas · Akun dikelola oleh Super Admin APTIKA
            </p>
          </div>

          {/* Right Column: APTIKA Value Proposition Panel */}
          <div className="flex flex-col justify-center gap-6 border-t border-hairline bg-surface-muted/35 p-7 dark:bg-surface-subtle/40 sm:p-10 md:border-t-0">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink">APTIKA Monitor</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                Platform terpadu pemantauan ketersediaan, latensi, dan keamanan layanan digital
                Pemerintah Provinsi Jawa Barat.
              </p>
            </div>

            <ul className="space-y-4">
              {APTIKA_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink text-surface shadow-sm dark:bg-surface-muted dark:text-brand">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">{item.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-hairline pt-4 text-[11px] text-ink-muted">
              Sesi terproteksi JWT · Zona Waktu <span className="font-mono text-ink">WIB</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
