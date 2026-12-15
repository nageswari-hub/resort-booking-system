const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  assigned: 'bg-sky-50 text-sky-800 border-sky-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  fulfilled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  checked_in: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  checked_out: 'bg-stone-100 text-stone-700 border-stone-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  available: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  occupied: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  dirty: 'bg-amber-50 text-amber-800 border-amber-200',
  cleaning: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  maintenance: 'bg-rose-50 text-rose-700 border-rose-200',
  open: 'bg-amber-50 text-amber-800 border-amber-200',
  in_progress: 'bg-sky-50 text-sky-800 border-sky-200',
  resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  suspended: 'bg-rose-50 text-rose-800 border-rose-200',
  archived: 'bg-stone-100 text-stone-600 border-stone-200',
  high: 'bg-orange-50 text-orange-800 border-orange-200',
  urgent: 'bg-rose-100 text-rose-800 border-rose-200',
  normal: 'bg-stone-100 text-stone-700 border-stone-200',
  low: 'bg-stone-50 text-stone-600 border-stone-200',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || 'bg-stone-100 text-stone-700 border-stone-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${style}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
