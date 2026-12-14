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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl overflow-y-auto max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
          <h2 className="text-base font-bold text-slate-800">
            {isEditing ? "Edit Pengaturan Website" : "Tambah Website Baru"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-600 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-xs rounded-lg border border-red-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Aplikasi / Layanan
            </label>
            <div className="relative">
              <Server className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Misal: Portal Diskominfo"
                className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">URL Website</label>
            <div className="relative">
              <Globe className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://diskominfo.jabarprov.go.id"
                className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          {!isEditing && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Perangkat Daerah (OPD)
              </label>
              <div className="relative">
                <div
                  className="flex items-center w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-xl cursor-pointer bg-white hover:border-teal-400"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                >
                  <Building2 className="absolute left-3 w-4 h-4 text-slate-400" />
                  <span className="block truncate text-slate-700 font-medium">
                    {selectedOpdLabel}
                  </span>
                  <ChevronDown className="absolute right-3 w-4 h-4 text-slate-400" />
                </div>

                {isDropdownOpen && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-52 overflow-y-auto py-1">
                    {opdList.map((opd) => (
                      <button
                        key={opd.code}
                        type="button"
                        className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-teal-50 truncate"
                        onClick={() => {
                          setDepartmentCode(opd.code);
                          setIsCustomOpd(false);
                          setIsDropdownOpen(false);
                        }}
                      >
                        <span className="font-bold">{opd.code.toUpperCase()}</span> - {opd.name}
                      </button>
                    ))}
                    <div className="h-px bg-slate-100 my-1" />
                    <button
                      type="button"
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-teal-600 hover:bg-teal-50"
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
                  className="mt-2 w-full px-3 py-2 text-xs border border-teal-200 bg-teal-50/30 rounded-xl outline-none uppercase"
                />
              )}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Timer className="w-3.5 h-3.5 text-teal-600" />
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
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    intervalSeconds === preset.value
                      ? "bg-teal-600 text-white border-teal-600"
                      : "bg-white text-slate-600 border-slate-200 hover:border-teal-400"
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
              className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 bg-white rounded-lg focus:border-teal-500 outline-none"
            />
            <p className="text-[10px] text-slate-500">
              Rentang diizinkan: 30 detik s/d 86.400 detik (24 jam). Default: {defaultIntervalHint} detik.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target SLA (%)
              </label>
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
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:border-teal-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keyword Wajib (opsional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={expectedKeyword}
                onChange={(e) => setExpectedKeyword(e.target.value)}
                placeholder="Misal: Jawa Barat"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={followRedirects}
                onChange={(e) => setFollowRedirects(e.target.checked)}
                className="rounded accent-teal-600"
              />
              Ikuti redirect internal (otomatis berhenti aman pada redirect SSO/login)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isMaintenance}
                onChange={(e) => setIsMaintenance(e.target.checked)}
                className="rounded accent-purple-600"
              />
              Mode Pemeliharaan (tunda pengecekan &amp; kecualikan dari pelanggaran SLA)
            </label>
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading || (!isEditing && !departmentCode)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition disabled:opacity-70"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isLoading ? "Menyimpan..." : isEditing ? "Simpan Perubahan" : "Simpan Aplikasi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
