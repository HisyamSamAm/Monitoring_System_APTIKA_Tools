"use client";

import React from "react";
import { Activity, AlertTriangle, Clock, ShieldCheck } from "lucide-react";

interface LoginBackdropProps {
  overlayRef: React.RefObject<HTMLDivElement>;
}

const PREVIEW_BARS = [
  { label: "Sen", value: "98.9%", height: "62%", peak: false },
  { label: "Sel", value: "99.2%", height: "72%", peak: false },
  { label: "Rab", value: "99.4%", height: "78%", peak: false },
  { label: "Kam", value: "99.8%", height: "94%", peak: true },
  { label: "Jum", value: "99.1%", height: "70%", peak: false },
  { label: "Sab", value: "99.5%", height: "82%", peak: false },
  { label: "Min", value: "99.6%", height: "86%", peak: false },
];

const PREVIEW_HEATMAP = [
  { opd: "DISDIK", cells: ["s", "s", "w", "s", "s", "s", "s"] },
  { opd: "DINKES", cells: ["s", "s", "s", "s", "d", "s", "s"] },
  { opd: "BAPENDA", cells: ["s", "s", "s", "s", "s", "w", "s"] },
  { opd: "DISKOMINFO", cells: ["s", "s", "s", "s", "s", "s", "s"] },
];

const PREVIEW_ROWS = [
  { code: "DK", name: "Portal Informasi Publik", opd: "Diskominfo Jabar", status: "Aktif", ms: "182 ms" },
  { code: "DD", name: "Sistem Layanan Pendidikan", opd: "Dinas Pendidikan", status: "Aktif", ms: "246 ms" },
  { code: "BP", name: "E-Layanan Pajak Daerah", opd: "Bapenda Jabar", status: "Peringatan", ms: "1.420 ms" },
];

/**
 * Decorative Dual-Mode miniature of the APTIKA NOC Overview rendered behind the login card.
 * Uses purely illustrative static numbers (zero API fetches) and exposes a single GPU-composited
 * blur overlay masked by CSS radial-gradient for the Cursor Spotlight Blur Reveal effect.
 */
export function LoginBackdrop({ overlayRef }: LoginBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 isolate select-none overflow-hidden bg-canvas"
    >
      {/* Sharp Underlying Dual-Mode NOC Dashboard Miniature */}
      <div className="mx-auto flex h-full w-full max-w-[1440px] flex-col gap-5 px-6 pb-8 pt-4 lg:pl-[88px] lg:pr-8">
        {/* Top Pill Bar Preview */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-28 rounded-full bg-surface shadow-soft dark:border dark:border-subtle" />
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ECFDF5] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#15803D] dark:bg-[#0F261F] dark:text-[#4ADE80]">
              <span className="h-2 w-2 rounded-full bg-status-online" />
              LIVE · 09:42:18 WIB
            </span>
          </div>
          <div className="hidden items-center gap-1 rounded-full bg-surface p-1 shadow-soft dark:border dark:border-subtle md:flex">
            {["Overview", "Layanan", "Non-Aktif", "OPD", "SLA"].map((tab, idx) => (
              <span
                key={tab}
                className={
                  idx === 0
                    ? "rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-surface dark:bg-brand dark:text-white"
                    : "px-3 py-1.5 text-xs font-medium text-ink-muted"
                }
              >
                {tab}
              </span>
            ))}
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="rounded-full bg-surface px-3.5 py-1.5 font-mono text-[11px] text-ink-muted shadow-soft dark:border dark:border-subtle">
              Cari layanan... ⌘K
            </span>
            <span className="h-9 w-9 rounded-full bg-surface shadow-soft dark:border dark:border-subtle" />
          </div>
        </div>

        {/* Floating Left Rail Preview */}
        <div className="fixed bottom-8 left-5 top-[84px] hidden w-[52px] flex-col items-center justify-between lg:flex">
          <div className="flex flex-col gap-2 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle">
            <span className="h-9 w-9 rounded-full bg-ink dark:bg-brand" />
            <span className="h-9 w-9 rounded-full bg-surface-muted" />
          </div>
          <div className="flex flex-col gap-2 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle">
            <span className="h-9 w-9 rounded-full bg-ink dark:bg-surface-muted" />
            <span className="h-9 w-9 rounded-full bg-surface-muted" />
            <span className="h-9 w-9 rounded-full bg-surface-muted" />
            <span className="h-9 w-9 rounded-full bg-surface-muted" />
          </div>
          <div className="flex flex-col gap-2 rounded-full bg-surface p-1.5 shadow-soft dark:border dark:border-subtle">
            <span className="h-9 w-9 rounded-full bg-surface-muted" />
          </div>
        </div>

        {/* Greeting Strip */}
        <div className="flex items-end justify-between gap-4 pt-1">
          <div>
            <p className="text-xl font-bold tracking-tight text-ink">
              Selamat Pagi, Operator NOC
            </p>
            <p className="text-xs text-ink-muted">
              316 aktif · 8 non-aktif · 5 lambat · Pemantauan berkala WIB
            </p>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink shadow-soft dark:border dark:border-subtle">
              7H · 30H
            </span>
            <span className="rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white">
              + Cek Semua
            </span>
          </div>
        </div>

        {/* Row 1: 4 Wave Sparkline KPI Cards (peeking right above the centered login card) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Obsidian Cobalt Spotlight */}
          <div className="relative overflow-hidden rounded-card bg-focal p-5 text-white shadow-soft-lg">
            <div
              className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-35 blur-2xl"
              style={{ background: "radial-gradient(circle, #2563EB 0%, transparent 70%)" }}
            />
            <div className="flex items-center justify-between text-xs text-white/70">
              <span>Kesehatan Global</span>
              <Activity className="h-4 w-4 text-blue-400" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">97.6%</p>
            <p className="mt-1 font-mono text-[11px] text-blue-300">316/329 layanan aktif</p>
            <svg viewBox="0 0 180 36" className="mt-3 h-8 w-full">
              <path
                d="M0 28 C35 24, 55 12, 90 16 C125 20, 145 8, 180 6"
                fill="none"
                stroke="#60A5FA"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Card 2: Layanan Non-Aktif */}
          <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Layanan Non-Aktif</span>
              <AlertTriangle className="h-4 w-4 text-status-offline" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink tabular-nums">8</p>
            <p className="mt-1 font-mono text-[11px] text-status-offline">2.4% dari total</p>
            <svg viewBox="0 0 180 36" className="mt-3 h-8 w-full">
              <path
                d="M0 20 C40 24, 70 10, 110 18 C140 24, 160 16, 180 14"
                fill="none"
                stroke="#EF4444"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Card 3: Rata-rata Latensi */}
          <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Rata-rata Latensi</span>
              <Clock className="h-4 w-4 text-brand" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink tabular-nums">
              248 <span className="text-base font-medium text-ink-muted">ms</span>
            </p>
            <p className="mt-1 font-mono text-[11px] text-ink-muted">P95 612 ms · 5 lambat</p>
            <svg viewBox="0 0 180 36" className="mt-3 h-8 w-full">
              <path
                d="M0 24 C35 16, 75 26, 115 14 C145 10, 165 18, 180 12"
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Card 4: Kepatuhan SLA & SSL */}
          <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Kepatuhan SLA &amp; SSL</span>
              <ShieldCheck className="h-4 w-4 text-status-online" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight text-ink tabular-nums">99.2%</p>
            <p className="mt-1 font-mono text-[11px] text-status-online">Target 99.5% · 2 SSL &lt;30h</p>
            <svg viewBox="0 0 180 36" className="mt-3 h-8 w-full">
              <path
                d="M0 26 C40 22, 80 18, 120 12 C150 9, 165 11, 180 7"
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Row 2: Bespoke Chart Trio Preview */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Diagonal-Striped Bars */}
          <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle lg:col-span-5">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs font-semibold text-ink">Ketersediaan 7 Hari</p>
                <p className="mt-1 text-2xl font-bold text-ink tabular-nums">99.36%</p>
              </div>
              <span className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-[10px] text-ink-muted">
                WIB
              </span>
            </div>
            <div className="mt-4 flex h-36 items-end gap-2">
              {PREVIEW_BARS.map((bar) => (
                <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="font-mono text-[9px] text-ink-muted">{bar.value}</span>
                  <div
                    style={{ height: bar.height }}
                    className={`w-full rounded-xl ${
                      bar.peak ? "bg-brand" : "bg-[#14161D] dark:bg-[#323748]"
                    }`}
                  />
                  <span className="text-[10px] text-ink-muted">{bar.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 4x7 OPD Stability Heatmap */}
          <div className="rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle lg:col-span-4">
            <p className="text-xs font-semibold text-ink">Stabilitas Klaster OPD</p>
            <div className="mt-4 space-y-3">
              {PREVIEW_HEATMAP.map((row) => (
                <div key={row.opd} className="flex items-center justify-between gap-3">
                  <span className="w-24 truncate font-mono text-[11px] font-semibold text-ink-secondary">
                    {row.opd}
                  </span>
                  <div className="flex flex-1 items-center justify-between">
                    {row.cells.map((c, i) => (
                      <span
                        key={i}
                        className={`h-5 w-5 rounded-full ${
                          c === "d"
                            ? "bg-status-offline"
                            : c === "w"
                              ? "bg-status-warning"
                              : "bg-brand"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 19-Tick SLA Radial Gauge Preview */}
          <div className="flex flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle lg:col-span-3">
            <p className="text-xs font-semibold text-ink">Indeks Kesehatan SLA</p>
            <div className="my-2 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold tracking-tight text-ink tabular-nums">97.6%</span>
              <span className="text-[11px] text-ink-muted">dari target SLA 99.5%</span>
            </div>
            <div className="rounded-2xl bg-surface-muted p-3 text-[11px] text-ink-secondary">
              <div className="flex justify-between">
                <span>Tercepat</span>
                <span className="font-mono font-semibold text-status-online">84 ms</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Terlambat</span>
                <span className="font-mono font-semibold text-status-warning">1.420 ms</span>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Flat Operational Table Preview */}
        <div className="overflow-hidden rounded-card bg-surface shadow-soft dark:border dark:border-subtle">
          <div className="border-b border-hairline px-5 py-3.5 text-xs font-semibold text-ink">
            Status Layanan Terkini
          </div>
          <div className="divide-y divide-hairline">
            {PREVIEW_ROWS.map((row) => (
              <div key={row.name} className="flex items-center justify-between gap-4 px-5 py-3 text-xs">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DBEAFE] text-[11px] font-bold text-[#1D4ED8] dark:bg-[#1E3A8A]/45 dark:text-[#93C5FD]">
                    {row.code}
                  </span>
                  <div>
                    <p className="font-semibold text-ink">{row.name}</p>
                    <p className="text-[11px] text-ink-muted">{row.opd}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-[11px] text-ink-muted">{row.ms}</span>
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] dark:bg-[#0F261F] dark:text-[#6EE7B7]">
                    {row.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Single GPU-Composited Blur Veil with Cursor Radial Reveal Mask */}
      <div
        ref={overlayRef}
        data-active="false"
        className="login-spotlight-mask pointer-events-none absolute inset-0 bg-canvas/55 dark:bg-canvas/60"
      />
    </div>
  );
}
