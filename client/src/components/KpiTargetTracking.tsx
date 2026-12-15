import { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, toDateInputValue } from '../lib/format';

interface KpiTargetItem {
  _id: string;
  kpi: 'occupancy' | 'adr' | 'revenue' | 'bookings';
  unit: 'percent' | 'currency' | 'count';
  targetValue: number;
  actualValue: number;
  achievementPercent: number;
  variance: number;
  status: 'achieved' | 'in_progress' | 'missed';
  startDate: string;
  endDate: string;
}

function getUnitForKpi(kpi: KpiTargetItem['kpi']): KpiTargetItem['unit'] {
  if (kpi === 'occupancy') return 'percent';
  if (kpi === 'bookings') return 'count';
  return 'currency';
}

function formatKpiValue(val: number, unit: KpiTargetItem['unit']): string {
  if (unit === 'percent') return `${val}%`;
  if (unit === 'currency') return formatCurrencyExact(val);
  return String(val);
}

export function KpiTargetTracking({ resortId }: { resortId?: string }) {
  const [targets, setTargets] = useState<KpiTargetItem[]>([]);
  const [kpiFilter, setKpiFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [kpi, setKpi] = useState<KpiTargetItem['kpi']>('occupancy');
  const [targetValue, setTargetValue] = useState('80');
  const [startDate, setStartDate] = useState(toDateInputValue(0));
  const [endDate, setEndDate] = useState(toDateInputValue(30));
  const [submitting, setSubmitting] = useState(false);

  const loadTargets = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (resortId) params.set('resortId', resortId);
      if (kpiFilter) params.set('kpi', kpiFilter);
      const res = await apiRequest<{ targets: KpiTargetItem[] }>(
        `/manager/kpi-targets?${params.toString()}`
      );
      setTargets(res.targets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load KPI targets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTargets();
  }, [resortId, kpiFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = Number(targetValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Target value must be 0 or greater.');
      return;
    }
    if (startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/manager/kpi-targets', {
        method: 'POST',
        body: JSON.stringify({
          kpi,
          unit: getUnitForKpi(kpi),
          targetValue: parsed,
          startDate,
          endDate,
        }),
      });
      await loadTargets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create KPI target.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="kpi-targets" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              KPI Target Tracking
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Track occupancy, ADR, revenue, and booking targets against actual performance.
          </p>
        </div>

        <select
          value={kpiFilter}
          onChange={(e) => setKpiFilter(e.target.value)}
          className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
        >
          <option value="">All KPIs</option>
          <option value="occupancy">Occupancy (%)</option>
          <option value="adr">ADR ($)</option>
          <option value="revenue">Revenue ($)</option>
          <option value="bookings">Bookings (Count)</option>
        </select>
      </div>

      <form onSubmit={handleCreate} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-5">
        <select
          value={kpi}
          onChange={(e) => setKpi(e.target.value as KpiTargetItem['kpi'])}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="occupancy">Occupancy (%)</option>
          <option value="adr">ADR ($)</option>
          <option value="revenue">Revenue ($)</option>
          <option value="bookings">Bookings (Count)</option>
        </select>
        <input
          type="number"
          min="0"
          step="0.01"
          required
          value={targetValue}
          onChange={(e) => setTargetValue(e.target.value)}
          placeholder="Target"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="date"
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <input
          type="date"
          required
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          {submitting ? 'Saving...' : 'Set Target'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-100" />
      ) : targets.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No KPI targets configured yet.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {targets.map((t) => (
            <div
              key={t._id}
              className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold uppercase text-[#0F2926]">{t.kpi}</span>
                  <span className="ml-2 text-[11px] text-stone-500">
                    {t.startDate.slice(0, 10)} → {t.endDate.slice(0, 10)}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    t.status === 'achieved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : t.status === 'missed'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {t.status.replace('_', ' ')}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between text-xs text-stone-600">
                <span>
                  Actual: <strong className="text-[#0F2926]">{formatKpiValue(t.actualValue, t.unit)}</strong> / Target:{' '}
                  <strong className="text-[#0F2926]">{formatKpiValue(t.targetValue, t.unit)}</strong>
                </span>
                <span className="font-semibold text-[#0F2926]">{t.achievementPercent}% achieved</span>
              </div>

              <div className="h-2 w-full rounded-full bg-stone-200">
                <div
                  style={{ width: `${Math.min(100, t.achievementPercent)}%` }}
                  className="h-2 rounded-full bg-[#0F2926]"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
