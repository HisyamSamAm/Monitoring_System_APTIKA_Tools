import React from "react";
import { cn } from "@/shared/lib/utils";

export type SidebarBadgeVariant =
  | "neutral"
  | "red"
  | "amber"
  | "blue"
  | "emerald"
  | "active";

interface SidebarBadgeProps {
  children: React.ReactNode;
  variant?: SidebarBadgeVariant;
  className?: string;
}

const variantClasses: Record<SidebarBadgeVariant, string> = {
  neutral: "bg-surface-muted text-ink-secondary border border-subtle",
  red: "bg-[#FEF2F2] text-[#B91C1C] font-bold border border-[#FECACA] dark:bg-[#2A1418] dark:text-[#FCA5A5] dark:border-[#7F1D1D]/50",
  amber:
    "bg-[#FFFBEB] text-[#92400E] font-bold border border-[#FDE68A] dark:bg-[#291E0E] dark:text-[#FCD34D] dark:border-[#92400E]/50",
  blue: "bg-[#EFF6FF] text-[#1D4ED8] font-bold border border-[#BFDBFE] dark:bg-[#172554]/50 dark:text-[#93C5FD] dark:border-[#1E40AF]/50",
  emerald:
    "bg-[#ECFDF5] text-[#15803D] font-bold border border-[#BBF7D0] dark:bg-[#0F261F] dark:text-[#6EE7B7] dark:border-[#065F46]/50",
  active: "bg-white/20 text-white font-medium",
};

export function SidebarBadge({
  children,
  variant = "neutral",
  className,
}: SidebarBadgeProps) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 font-mono text-[10px] transition-colors",
        variantClasses[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
