import React from "react";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  icon?: React.ElementType;
  tag?: string;
}

export function PageHeader({ title, subtitle, icon: Icon, tag }: PageHeaderProps) {
  return (
    <div className="space-y-0.5">
      {tag && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-brand">
          {Icon && <Icon className="h-3 w-3" />}
          {tag}
        </span>
      )}
      <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
      <p className="text-xs text-ink/55">{subtitle}</p>
    </div>
  );
}
