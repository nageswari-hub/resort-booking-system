import { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  accent?: 'emerald' | 'gold' | 'slate' | 'rose';
}

const ACCENTS = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-100',
  gold: 'bg-amber-50 text-amber-800 border-amber-100',
  slate: 'bg-slate-100 text-slate-800 border-slate-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-100',
};

export function KpiCard({ label, value, subtitle, icon, accent = 'emerald' }: KpiCardProps) {
  return (
    <div className="rounded-2xl bg-white border border-stone-200/80 p-5 shadow-xs hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-[#0F2926] tracking-tight">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-stone-500">{subtitle}</p>}
        </div>
        <div className={`p-2.5 rounded-xl border ${ACCENTS[accent]}`}>{icon}</div>
      </div>
    </div>
  );
}
