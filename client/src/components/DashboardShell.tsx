import { ReactNode } from 'react';

interface DashboardShellProps {
  badge: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function DashboardShell({
  badge,
  title,
  subtitle,
  actions,
  children,
}: DashboardShellProps) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 border-b border-stone-200/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#0F2926]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#0F2926]">
            {badge}
          </span>
          <h1 className="mt-2 font-serif-display text-3xl font-bold text-[#0F2926] sm:text-4xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-stone-600">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
