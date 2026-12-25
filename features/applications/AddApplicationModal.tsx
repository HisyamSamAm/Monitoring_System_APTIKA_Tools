"use client";

import React, { useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, Globe, Loader2, Server, Timer, X } from "lucide-react";

import { useMonitoringData } from "@/shared/lib/monitoring-store";
import type { DepartmentOption } from "@/shared/types/common";
import {
  createApplication,
  fetchDepartments,
  fetchMonitoringDefaults,
  updateApplication,
} from "./api";
import type { EditableApplication } from "./types";

interface AddApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingApp?: EditableApplication | null;
}

const INTERVAL_PRESETS = [
  { value: 30, label: "30 dtk" },
  { value: 60, label: "60 dtk" },
  { value: 300, label: "300 dtk (5m)" },
  { value: 600, label: "600 dtk (10m)" },
];

export function AddApplicationModal({
  isOpen,
  onClose,
  onSuccess,
  editingApp = null,
}: AddApplicationModalProps) {
  const { departments } = useMonitoringData();
  const isEditing = Boolean(editingApp);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState<number>(300);
  const [slaTargetPercent, setSlaTargetPercent] = useState<number>(99.5);
  const [defaultIntervalHint, setDefaultIntervalHint] = useState<number>(300);
  const [intervalTouched, setIntervalTouched] = useState(false);
  const [slaTouched, setSlaTouched] = useState(false);
  const intervalTouchedRef = useRef(false);
  const slaTouchedRef = useRef(false);
  const [expectedKeyword, setExpectedKeyword] = useState("");
  const [followRedirects, setFollowRedirects] = useState(true);
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [isCustomOpd, setIsCustomOpd] = useState(false);

  const [fallbackOpds, setFallbackOpds] = useState<DepartmentOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const opdList = departments.length > 0 ? departments : fallbackOpds;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError("");
    setIsDropdownOpen(false);
    setIntervalTouched(false);
    setSlaTouched(false);
    intervalTouchedRef.current = false;
    slaTouchedRef.current = false;

    if (editingApp) {
      setName(editingApp.name || "");
      setUrl(editingApp.url || "");
      setDepartmentCode(editingApp.opdCode || "");
      setIntervalSeconds(editingApp.intervalSeconds || 300);
      setSlaTargetPercent(editingApp.slaTargetPercent ?? 99.5);
      setExpectedKeyword(editingApp.expectedKeyword || "");
      setFollowRedirects(editingApp.followRedirects !== false);
      setIsMaintenance(String(editingApp.status || "").toLowerCase() === "maintenance");
      setIsCustomOpd(false);
    } else {
      setName("");
      setUrl("");
      setDepartmentCode("");
      setIntervalSeconds(300);
      setSlaTargetPercent(99.5);
      setDefaultIntervalHint(300);
      setExpectedKeyword("");
      setFollowRedirects(true);
      setIsMaintenance(false);
      setIsCustomOpd(false);

      fetchMonitoringDefaults()
        .then((defs) => {
          if (!active) return;
          setDefaultIntervalHint(defs.defaultIntervalSeconds);
          if (!intervalTouchedRef.current) setIntervalSeconds(defs.defaultIntervalSeconds);
          if (!slaTouchedRef.current) setSlaTargetPercent(defs.defaultSlaTarget);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [isOpen, editingApp]);

  useEffect(() => {
    if (!isOpen || departments.length > 0) return;
    let active = true;
    fetchDepartments()
      .then((list) => {
        if (active) setFallbackOpds(list);
      })
      .catch(() => {
        if (active) setFallbackOpds([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, departments.length]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    const parsedInterval = Number(intervalSeconds);
    if (!Number.isInteger(parsedInterval) || parsedInterval < 30 || parsedInterval > 86400) {
      setError("Interval pengecekan harus antara 30 hingga 86400 detik.");
      setIsLoading(false);
      return;
    }

    try {
      const wasMaintenance = String(editingApp?.status || "").toLowerCase() === "maintenance";
      const statusUpdate = isEditing
        ? isMaintenance
          ? { status: "MAINTENANCE" }
          : wasMaintenance
            ? { status: "ONLINE" }
            : {}
        : {
            departmentCode: departmentCode.toLowerCase().replace(/\s+/g, ""),
            isActive: true,
            status: isMaintenance ? "MAINTENANCE" : "ONLINE",
          };

      const payload: Record<string, unknown> = {
        name: name.trim(),
        url: url.trim(),
        ...(isEditing || intervalTouched ? { intervalSeconds: parsedInterval } : {}),
        ...(isEditing || slaTouched ? { slaTargetPercent: Number(slaTargetPercent) } : {}),
        expectedKeyword: expectedKeyword.trim() || null,
        followRedirects,
        ...statusUpdate,
      };

      if (isEditing && editingApp) {
        await updateApplication(editingApp.id, payload);
      } else {
        await createApplication(payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Gagal menyimpan aplikasi.");
    } finally {
      setIsLoading(false);
    }
  };

  const matchedOpd = opdList.find((o) => o.code.toLowerCase() === departmentCode.toLowerCase());
  const selectedOpdLabel = isCustomOpd
    ? "+ Tambah OPD Lainnya (Custom)"
    : matchedOpd
      ? `${matchedOpd.code.toUpperCase()} - ${matchedOpd.name}`
      : departmentCode
        ? departmentCode.toUpperCase()
        : "-- Pilih Perangkat Daerah --";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-card border border-subtle bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface-muted px-6 py-4">
          <h2 className="text-base font-bold text-ink">
            {isEditing ? "Edit Pengaturan Website" : "Tambah Website Baru"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C] dark:border-[#7F1D1D]/60 dark:bg-[#2A1418] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">
              Nama Aplikasi / Layanan
            </label>
            <div className="relative">
              <Server className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Misal: Portal Diskominfo"
                className="w-full rounded-xl border border-subtle bg-surface-muted py-2 pl-9 pr-4 text-xs text-ink outline-none focus:border-brand focus:bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">URL Website</label>
            <div className="relative">
              <Globe className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://diskominfo.jabarprov.go.id"
                className="w-full rounded-xl border border-subtle bg-surface-muted py-2 pl-9 pr-4 text-xs text-ink outline-none focus:border-brand focus:bg-surface"
              />
            </div>
          </div>

          {!isEditing && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Perangkat Daerah (OPD)
              </label>
              <div className="relative">
                <div
                  className="flex w-full cursor-pointer items-center rounded-xl border border-subtle bg-surface-muted py-2 pl-9 pr-8 text-xs hover:border-brand/60"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                >
                  <Building2 className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted" />
                  <span className="block truncate font-medium text-ink">{selectedOpdLabel}</span>
                  <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-muted" />
                </div>

                {isDropdownOpen && (
                  <div className="absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-2xl border border-subtle bg-surface py-1 shadow-xl">
                    {opdList.map((opd) => (
                      <button
                        key={opd.code}
                        type="button"
                        className="w-full truncate px-3 py-2 text-left text-xs text-ink hover:bg-surface-muted"
                        onClick={() => {
                          setDepartmentCode(opd.code);
                          setIsCustomOpd(false);
                          setIsDropdownOpen(false);
                        }}
                      >
                        <span className="font-bold">{opd.code.toUpperCase()}</span> - {opd.name}
                      </button>
                    ))}
                    <div className="my-1 h-px bg-hairline" />
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-brand hover:bg-surface-muted"
                      onClick={() => {
                        setDepartmentCode("");
                        setIsCustomOpd(true);
                        setIsDropdownOpen(false);
                      }}
                    >
                      + Tambah OPD Lainnya (Custom)
                    </button>
                  </div>
                )}
              </div>

              {isCustomOpd && (
                <input
                  type="text"
                  required
                  value={departmentCode}
                  onChange={(e) => setDepartmentCode(e.target.value)}
                  placeholder="Ketik kode OPD baru (contoh: disdik, bapenda)"
                  className="mt-2 w-full rounded-xl border border-brand/40 bg-brand/5 px-3 py-2 text-xs uppercase text-ink outline-none focus:border-brand"
                />
              )}
            </div>
          )}

          <div className="space-y-2 rounded-2xl border border-hairline bg-surface-muted/70 p-3.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Timer className="h-3.5 w-3.5 text-brand" />
              Interval Pengecekan (detik)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INTERVAL_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setIntervalSeconds(preset.value);
                    setIntervalTouched(true);
                    intervalTouchedRef.current = true;
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    intervalSeconds === preset.value
                      ? "border-brand bg-brand text-white"
                      : "border-subtle bg-surface text-ink-secondary hover:border-brand/50"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={30}
              max={86400}
              step={1}
              required
              value={intervalSeconds}
              onChange={(e) => {
                setIntervalSeconds(Number(e.target.value));
                setIntervalTouched(true);
                intervalTouchedRef.current = true;
              }}
              className="w-full rounded-xl border border-subtle bg-surface px-3 py-1.5 font-mono text-xs text-ink outline-none focus:border-brand"
            />
            <p className="text-[10px] text-ink-muted">
              Rentang diizinkan: 30 detik s/d 86.400 detik (24 jam). Default: {defaultIntervalHint}{" "}
              detik.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">Target SLA (%)</label>
              <input
                type="number"
                min={90}
                max={100}
                step={0.1}
                value={slaTargetPercent}
                onChange={(e) => {
                  setSlaTargetPercent(Number(e.target.value));
                  setSlaTouched(true);
                  slaTouchedRef.current = true;
                }}
                className="w-full rounded-xl border border-subtle bg-surface-muted px-3 py-1.5 font-mono text-xs text-ink outline-none focus:border-brand focus:bg-surface"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Keyword Wajib (opsional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={expectedKeyword}
                onChange={(e) => setExpectedKeyword(e.target.value)}
                placeholder="Misal: Jawa Barat"
                className="w-full rounded-xl border border-subtle bg-surface-muted px-3 py-1.5 text-xs text-ink outline-none focus:border-brand focus:bg-surface"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs text-ink-secondary">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={followRedirects}
                onChange={(e) => setFollowRedirects(e.target.checked)}
                className="rounded accent-brand"
              />
              Ikuti redirect internal (otomatis berhenti aman pada redirect SSO/login)
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isMaintenance}
                onChange={(e) => setIsMaintenance(e.target.checked)}
                className="rounded accent-purple-600"
              />
              Mode Pemeliharaan (tunda pengecekan &amp; kecualikan dari pelanggaran SLA)
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full border border-subtle bg-surface-muted px-4 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading || (!isEditing && !departmentCode)}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-70"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? "Menyimpan..." : isEditing ? "Simpan Perubahan" : "Simpan Aplikasi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
