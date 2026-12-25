"use client";

import { useMemo } from "react";
import Link from "next/link";
import * as Tooltip from "@radix-ui/react-tooltip";

import { cn } from "@/shared/lib/utils";
import { buildOpdStabilityMatrix, type HeatmapCellState } from "./dashboard-chart-utils";

interface OpdStabilityHeatmapProps {
  applications: any[];
  statusEvents: any[];
  totalOpdCount: number;
}

function cellVisualClass(state: HeatmapCellState): string {
  if (state === "outage") return "bg-status-offline";
  if (state === "degraded") return "bg-[#14161D] dark:bg-status-warning";
  if (state === "striped") return "bg-brand/90";
  if (state === "stable") return "bg-brand";
  return "bg-subtle";
}

export function OpdStabilityHeatmap({
  applications,
  statusEvents,
  totalOpdCount,
}: OpdStabilityHeatmapProps) {
  const matrix = useMemo(
    () => buildOpdStabilityMatrix(applications, statusEvents),
    [applications, statusEvents]
  );

  return (
    <section className="flex h-full flex-col justify-between rounded-card bg-surface p-5 shadow-soft dark:border dark:border-subtle dark:shadow-soft-dark sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold tracking-tight text-ink">
            Stabilitas Klaster OPD
          </h3>
          <Link
            href="/opd"
            className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-secondary transition-colors hover:text-ink"
          >
            {totalOpdCount} OPD
          </Link>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-brand" /> Stabil
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#14161D] dark:bg-status-warning" /> Degradasi
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-offline" /> Gangguan
          </span>
        </div>
      </div>

      {matrix.rows.length === 0 ? (
        <div className="my-auto py-8 text-center text-xs text-ink-muted">
          Belum ada data klaster Perangkat Daerah.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {matrix.rows.map((row) => (
            <div key={row.code} className="flex items-center gap-2.5">
              <Link
                href={`/opd/${row.code.toLowerCase()}`}
                title={row.name}
                className="w-[82px] shrink-0 truncate text-[11px] font-semibold text-ink-secondary transition-colors hover:text-brand"
              >
                {row.code}
              </Link>
              <div className="grid flex-1 grid-cols-7 place-items-center gap-1.5">
                {row.cells.map((cell) => (
                  <Tooltip.Root key={cell.dayKey}>
                    <Tooltip.Trigger asChild>
                      <span
                        tabIndex={0}
                        aria-label={`${row.name} — ${cell.summary}`}
                        className={cn(
                          "relative block h-6 w-6 overflow-hidden rounded-full transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-brand",
                          cellVisualClass(cell.state)
                        )}
                      >
                        {cell.state === "striped" && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0"
                            style={{
                              backgroundImage:
                                "repeating-linear-gradient(-35deg, transparent, transparent 3px, rgba(255,255,255,0.35) 3px, rgba(255,255,255,0.35) 5px)",
                            }}
                          />
                        )}
                      </span>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content
                        sideOffset={6}
                        className="z-50 rounded-full bg-ink px-3 py-1 text-[11px] font-medium text-surface shadow-soft-lg"
                      >
                        {row.code} · {cell.summary}
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                ))}
              </div>
            </div>
          ))}

          {/* Weekday axis aligned beneath the 7 dot columns */}
          <div className="flex items-center gap-2.5 pt-1">
            <span className="w-[82px] shrink-0" />
            <div className="grid flex-1 grid-cols-7 place-items-center gap-1.5">
              {matrix.days.map((day) => (
                <span
                  key={day.key}
                  className="text-[10px] font-semibold text-ink-muted"
                  title={day.dateLabel}
                >
                  {day.shortLabel}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
