import React from "react";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  icon?: React.ElementType;
  tag?: string;
}

export function PageHeader({ title, subtitle, icon: Icon, tag }: PageHeaderProps) {
  return (
    <div className="space-y-1">
      {tag && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-brand">
          {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
          {tag}
        </span>
      )}
      <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
      <p className="text-xs text-ink-muted">{subtitle}</p>
    </div>
  );
}
