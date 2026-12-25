import {
  AlertTriangle,
  CheckCircle2,
  LayoutGrid,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import type { StatusKey, StatusMetric } from "@/shared/types/common";
import { cn } from "@/shared/lib/utils";

const statusStyles: Record<
  StatusKey,
  { icon: LucideIcon; iconBg: string; iconColor: string; valueColor: string; labelColor: string }
> = {
  total: {
    icon: LayoutGrid,
    iconBg: "bg-brand-soft",
    iconColor: "text-brand",
    valueColor: "text-ink",
    labelColor: "text-ink-muted",
  },
  online: {
    icon: CheckCircle2,
    iconBg: "bg-emerald-50 dark:bg-[#0F261F]",
    iconColor: "text-status-online",
    valueColor: "text-status-online",
    labelColor: "text-ink-muted",
  },
  warning: {
    icon: AlertTriangle,
    iconBg: "bg-amber-50 dark:bg-[#291E0E]",
    iconColor: "text-status-warning",
    valueColor: "text-status-warning",
    labelColor: "text-ink-muted",
  },
  offline: {
    icon: XCircle,
    iconBg: "bg-red-50 dark:bg-[#2A1418]",
    iconColor: "text-status-offline",
    valueColor: "text-status-offline",
    labelColor: "text-ink-muted",
  },
  maintenance: {
    icon: Wrench,
    iconBg: "bg-purple-50 dark:bg-[#211936]",
    iconColor: "text-status-maintenance",
    valueColor: "text-ink",
    labelColor: "text-ink-muted",
  },
};

interface StatusCardProps {
  metric: StatusMetric;
}

export function StatusCard({ metric }: StatusCardProps) {
  const style = statusStyles[metric.key];
  const Icon = style.icon;

  const numericValue = Number(metric.value);
  const formattedValue = Number.isFinite(numericValue)
    ? numericValue.toLocaleString("id-ID")
    : String(metric.value ?? "0");

  return (
    <div className="rounded-card bg-surface p-5 shadow-soft transition-shadow hover:shadow-soft-lg dark:border dark:border-subtle dark:shadow-soft-dark">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-ink-secondary">{metric.label}</p>
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
            style.iconBg
          )}
        >
          <Icon className={cn("h-4 w-4", style.iconColor)} aria-hidden="true" />
        </span>
      </div>
      <p className={cn("mt-3 text-3xl font-bold tracking-tight tabular-nums", style.valueColor)}>
        {formattedValue}
      </p>
      <p className={cn("mt-1 text-xs", style.labelColor)}>{metric.subLabel}</p>
    </div>
  );
}
