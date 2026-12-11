"use client";

import { useState, useEffect } from "react";
import { CheckCircle2, HardDrive, KeyRound, Loader2, Save, AlertCircle } from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import { apiFetch } from "@/lib/api-client";

interface RetentionSettings {
  screenshotRetentionDays: number;
  logRetentionHours: number;
  defaultIntervalSeconds: number;
  defaultSlaTarget: number;
}

export function SettingsView() {
  const { user, isSuperAdmin, setLoginModalOpen } = useAuth();
  const [screenshotRetentionDays, setScreenshotRetentionDays] = useState<number>(14);
  const [logRetentionHours, setLogRetentionHours] = useState<number>(72);
  const [defaultIntervalSeconds, setDefaultIntervalSeconds] = useState<number>(300);
  const [defaultSlaTarget, setDefaultSlaTarget] = useState<number>(99.5);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    setIsLoading(true);
    apiFetch<RetentionSettings>("/api/settings/retention")
      .then((data) => {
        if (data.screenshotRetentionDays === 14 || data.screenshotRetentionDays === 30) {
          setScreenshotRetentionDays(data.screenshotRetentionDays);
        }
        if (Number.isFinite(data.logRetentionHours)) setLogRetentionHours(data.logRetentionHours);
        if (Number.isFinite(data.defaultIntervalSeconds)) setDefaultIntervalSeconds(data.defaultIntervalSeconds);
        if (Number.isFinite(data.defaultSlaTarget)) setDefaultSlaTarget(data.defaultSlaTarget);
      })
      .catch((err) => {
        setFeedback({ ok: false, msg: err?.message || "Gagal memuat pengaturan retensi dari server." });
      })
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<RetentionSettings>("/api/settings/retention", {
        method: "PUT",
        body: JSON.stringify({
          screenshotRetentionDays,
          logRetentionHours: Number(logRetentionHours),
          defaultIntervalSeconds: Number(defaultIntervalSeconds),
          defaultSlaTarget: Number(defaultSlaTarget),
        }),
      });
      setScreenshotRetentionDays(updated.screenshotRetentionDays);
      setLogRetentionHours(updated.logRetentionHours);
      setDefaultIntervalSeconds(updated.defaultIntervalSeconds);
      setDefaultSlaTarget(updated.defaultSlaTarget);
      setFeedback({ ok: true, msg: "Pengaturan retensi & monitoring berhasil disimpan ke database." });
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message || "Gagal menyimpan pengaturan." });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Account Info Card */}
      <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-ink">Informasi Akun Pengguna</h2>
        <p className="text-xs text-ink/45">Data sesi dan tingkat otorisasi sistem Anda saat ini</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-canvas/40 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand font-mono text-base font-bold text-white shadow-sm">
              {user?.initials || "SA"}
            </span>
            <div>
              <p className="text-sm font-bold text-ink">{user?.name}</p>
              <p className="text-xs text-ink/60">{user?.email}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand">
                  {user?.roleLabel}
                </span>
                {user?.opdName && <span className="text-[11px] text-ink/50">({user.opdName})</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLoginModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-bold text-brand shadow-sm hover:bg-canvas"
          >
            <KeyRound className="h-4 w-4" />
            Ganti / Beralih Akun
          </button>
        </div>
      </div>

      {/* Retention & Default Monitoring Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-brand" />
            <div>
              <h3 className="text-base font-semibold text-ink">
                Kebijakan Auto-Cleanup Screenshot (Hemat Penyimpanan)
              </h3>
              <p className="text-xs text-ink/45">
                File gambar tangkapan layar dan baris database yang melewati batas usia akan dihapus otomatis oleh worker retensi harian
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 text-xs text-ink/50 py-4">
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
                    className={`flex cursor-pointer items-start justify-between rounded-xl border p-4 text-xs transition-all ${
                      screenshotRetentionDays === opt.val
                        ? "border-brand bg-brand-soft/30 text-brand ring-1 ring-brand"
                        : "border-border bg-white text-ink hover:bg-canvas"
                    }`}
                  >
                    <div>
                      <p className="font-bold">{opt.title}</p>
                      <p className="text-[11px] text-ink/60 mt-0.5">{opt.desc}</p>
                    </div>
                    <input
                      type="radio"
                      name="screenshotRetentionDays"
                      value={opt.val}
                      checked={screenshotRetentionDays === opt.val}
                      onChange={() => setScreenshotRetentionDays(opt.val)}
                      disabled={!isSuperAdmin}
                      className="accent-brand mt-0.5"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                <div>
                  <label className="block text-[11px] font-bold text-ink/60 uppercase tracking-wider mb-1">
                    Default Interval Cek (detik)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={86400}
                    value={defaultIntervalSeconds}
                    onChange={(e) => setDefaultIntervalSeconds(Number(e.target.value))}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-lg border border-border px-3 py-2 text-xs font-mono text-ink focus:border-brand focus:outline-none"
                  />
                  <p className="text-[10px] text-ink/45 mt-1">Rentang: 30–86.400 detik</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink/60 uppercase tracking-wider mb-1">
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
                    className="w-full rounded-lg border border-border px-3 py-2 text-xs font-mono text-ink focus:border-brand focus:outline-none"
                  />
                  <p className="text-[10px] text-ink/45 mt-1">Standar default: 99.50%</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink/60 uppercase tracking-wider mb-1">
                    Retensi Log Mentah (jam)
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={720}
                    value={logRetentionHours}
                    onChange={(e) => setLogRetentionHours(Number(e.target.value))}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-lg border border-border px-3 py-2 text-xs font-mono text-ink focus:border-brand focus:outline-none"
                  />
                  <p className="text-[10px] text-ink/45 mt-1">Rollup P95 harian tetap tersimpan</p>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {feedback ? (
            <span
              className={`flex items-center gap-1.5 text-xs font-bold ${
                feedback.ok ? "text-status-online" : "text-status-offline"
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
              {feedback.msg}
            </span>
          ) : (
            <span className="text-xs text-ink/45">
              {isSuperAdmin
                ? "Perubahan disimpan ke tabel system_settings PostgreSQL."
                : "Hanya Super Admin yang dapat mengubah kebijakan sistem."}
            </span>
          )}

          {isSuperAdmin && (
            <button
              type="submit"
              disabled={isSaving || isLoading}
              className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-brand/90 transition-colors disabled:opacity-60"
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
