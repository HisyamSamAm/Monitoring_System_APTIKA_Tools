"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import {
  AlertCircle,
  CheckCircle2,
  HardDrive,
  KeyRound,
  LayoutGrid,
  Loader2,
  Monitor,
  Moon,
  Save,
  Sun,
} from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { useAuth } from "@/shared/lib/auth-context";
import { useMonitoringData, type LayoutMode } from "@/shared/lib/monitoring-store";
import { fetchRetentionSettings, updateRetentionSettings } from "./api";

export function SettingsView() {
  const { user, isSuperAdmin, setLoginModalOpen } = useAuth();
  const { theme, setTheme } = useTheme();
  const { layoutMode, setLayoutMode } = useMonitoringData();
  const [mounted, setMounted] = useState(false);

  const [screenshotRetentionDays, setScreenshotRetentionDays] = useState<number>(14);
  const [logRetentionHours, setLogRetentionHours] = useState<number>(72);
  const [defaultIntervalSeconds, setDefaultIntervalSeconds] = useState<number>(300);
  const [defaultSlaTarget, setDefaultSlaTarget] = useState<number>(99.5);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setIsLoading(true);
    fetchRetentionSettings()
      .then((data) => {
        if (data.screenshotRetentionDays === 14 || data.screenshotRetentionDays === 30) {
          setScreenshotRetentionDays(data.screenshotRetentionDays);
        }
        if (Number.isFinite(data.logRetentionHours)) setLogRetentionHours(data.logRetentionHours);
        if (Number.isFinite(data.defaultIntervalSeconds))
          setDefaultIntervalSeconds(data.defaultIntervalSeconds);
        if (Number.isFinite(data.defaultSlaTarget)) setDefaultSlaTarget(data.defaultSlaTarget);
      })
      .catch((err) => {
        setFeedback({
          ok: false,
          msg: err?.message || "Gagal memuat pengaturan retensi dari server.",
        });
      })
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await updateRetentionSettings({
        screenshotRetentionDays,
        logRetentionHours: Number(logRetentionHours),
        defaultIntervalSeconds: Number(defaultIntervalSeconds),
        defaultSlaTarget: Number(defaultSlaTarget),
      });
      setScreenshotRetentionDays(updated.screenshotRetentionDays);
      setLogRetentionHours(updated.logRetentionHours);
      setDefaultIntervalSeconds(updated.defaultIntervalSeconds);
      setDefaultSlaTarget(updated.defaultSlaTarget);
      setFeedback({
        ok: true,
        msg: "Pengaturan retensi & monitoring berhasil disimpan ke database.",
      });
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || "Gagal menyimpan pengaturan." });
    } finally {
      setIsSaving(false);
    }
  };

  const activeTheme = mounted ? theme || "light" : "light";

  const themeOptions = [
    { key: "light", label: "Light", desc: "Soft Stone untuk ruang terang", icon: Sun },
    { key: "dark", label: "Dark", desc: "Obsidian NOC untuk shift malam", icon: Moon },
    { key: "system", label: "System", desc: "Ikuti preferensi perangkat", icon: Monitor },
  ] as const;

  const layoutOptions: Array<{ key: LayoutMode; label: string; desc: string }> = [
    { key: "default", label: "Default", desc: "Rail melayang penuh & ruang lega" },
    { key: "compact", label: "Compact", desc: "Kepadatan layar tinggi untuk NOC" },
    { key: "focus", label: "Focus", desc: "Sembunyikan rail samping saat memantau" },
  ];

  return (
    <div className="max-w-4xl space-y-6">
      {/* Display & Ergonomics Card (CodeXr Dual-Mode) */}
      <div className="space-y-5 rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-ink">Display &amp; Ergonomics</h2>
            <p className="text-xs text-ink-muted">
              Atur tema Dual-Mode dan kepadatan tata letak layar operator secara langsung
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Tema Tampilan
            </p>
            <div className="grid grid-cols-3 gap-2">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = activeTheme === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setTheme(opt.key)}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-start gap-1.5 rounded-2xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      active
                        ? "border-brand bg-brand/10 text-brand ring-1 ring-brand"
                        : "border-subtle bg-surface-muted/60 text-ink hover:bg-surface-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="text-[10px] leading-snug text-ink-muted">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Mode Tata Letak
            </p>
            <div className="grid grid-cols-3 gap-2">
              {layoutOptions.map((opt) => {
                const active = layoutMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setLayoutMode(opt.key)}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      active
                        ? "border-brand bg-brand/10 text-brand ring-1 ring-brand"
                        : "border-subtle bg-surface-muted/60 text-ink hover:bg-surface-muted"
                    )}
                  >
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="text-[10px] leading-snug text-ink-muted">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Account Info Card */}
      <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle sm:p-6">
        <h2 className="text-base font-semibold text-ink">Informasi Akun Pengguna</h2>
        <p className="text-xs text-ink-muted">Data sesi dan tingkat otorisasi sistem Anda saat ini</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-surface-muted/60 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand font-mono text-base font-bold text-white shadow-soft">
              {user?.initials || "SA"}
            </span>
            <div>
              <p className="text-sm font-bold text-ink">{user?.name}</p>
              <p className="text-xs text-ink-secondary">{user?.email}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-bold text-brand">
                  {user?.roleLabel}
                </span>
                {user?.opdName && <span className="text-[11px] text-ink-muted">({user.opdName})</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLoginModalOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-4 py-2 text-xs font-semibold text-brand shadow-sm transition-colors hover:bg-surface-muted"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Ganti / Beralih Akun
          </button>
        </div>
      </div>

      {/* Retention Policy Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="space-y-4 rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle sm:p-6">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-brand" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-ink">
                Kebijakan Auto-Cleanup Screenshot (Hemat Penyimpanan)
              </h3>
              <p className="text-xs text-ink-muted">
                File gambar tangkapan layar dan baris database yang melewati batas usia akan dihapus otomatis oleh worker retensi harian
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-brand" /> Memuat kebijakan aktif...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    val: 14,
                    title: "14 Hari (2 Minggu)",
                    desc: "Direkomendasikan untuk hemat ruang penyimpanan free-tier",
                  },
                  {
                    val: 30,
                    title: "30 Hari (1 Bulan)",
                    desc: "Menyimpan arsip visual hingga 1 bulan penuh",
                  },
                ].map((opt) => (
                  <label
                    key={opt.val}
                    className={cn(
                      "flex cursor-pointer items-start justify-between rounded-2xl border p-4 text-xs transition-all",
                      screenshotRetentionDays === opt.val
                        ? "border-brand bg-brand/10 text-brand ring-1 ring-brand"
                        : "border-subtle bg-surface-muted/50 text-ink hover:bg-surface-muted"
                    )}
                  >
                    <div>
                      <p className="font-bold">{opt.title}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">{opt.desc}</p>
                    </div>
                    <input
                      type="radio"
                      name="screenshotRetentionDays"
                      value={opt.val}
                      checked={screenshotRetentionDays === opt.val}
                      onChange={() => setScreenshotRetentionDays(opt.val)}
                      disabled={!isSuperAdmin}
                      className="mt-0.5 accent-brand"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-hairline pt-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Default Interval Cek (detik)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={86400}
                    value={defaultIntervalSeconds}
                    onChange={(e) => setDefaultIntervalSeconds(Number(e.target.value))}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-xl border border-subtle bg-surface-muted px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-ink-muted">Rentang: 30–86.400 detik</p>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Default Target SLA (%)
                  </label>
                  <input
                    type="number"
                    min={90}
                    max={100}
                    step={0.05}
                    value={defaultSlaTarget}
                    onChange={(e) => setDefaultSlaTarget(Number(e.target.value))}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-xl border border-subtle bg-surface-muted px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-ink-muted">Standar default: 99.50%</p>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Retensi Log Mentah (jam)
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={720}
                    value={logRetentionHours}
                    onChange={(e) => setLogRetentionHours(Number(e.target.value))}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-xl border border-subtle bg-surface-muted px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:bg-surface focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-ink-muted">Rollup P95 harian tetap tersimpan</p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {feedback ? (
            <span
              className={cn(
                "flex items-center gap-1.5 text-xs font-semibold",
                feedback.ok ? "text-status-online" : "text-status-offline"
              )}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
              )}
              {feedback.msg}
            </span>
          ) : (
            <span className="text-xs text-ink-muted">
              {isSuperAdmin
                ? "Perubahan disimpan ke tabel system_settings PostgreSQL."
                : "Hanya Super Admin yang dapat mengubah kebijakan sistem."}
            </span>
          )}

          {isSuperAdmin && (
            <button
              type="submit"
              disabled={isSaving || isLoading}
              className="flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-xs font-semibold text-white shadow-soft transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isSaving ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
