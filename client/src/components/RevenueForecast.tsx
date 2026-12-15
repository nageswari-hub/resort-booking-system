import { useEffect, useState } from 'react';
import { LineChart } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface ForecastPoint {
  date: string;
  confirmedRevenue: number;
  estimatedRevenue: number;
  expectedOccupancyPercent: number;
  expectedRoomNights: number;
}

interface ForecastResponse {
  horizonDays: number;
  projectedRevenue: number;
  confirmedRevenue: number;
  estimatedFutureRevenue: number;
  expectedOccupancyPercent: number;
  expectedRoomNights: number;
  projectedAdr: number;
  historicalComparison: {
    available: boolean;
    previousPeriodRevenue: number | null;
    note: string;
  };
  assumptions: string;
  daily: ForecastPoint[];
}

export function RevenueForecast({ resortId }: { resortId?: string }) {
  const [horizonDays, setHorizonDays] = useState<7 | 30 | 60 | 90>(30);
  const [data, setData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ days: String(horizonDays) });
        if (resortId) params.set('resortId', resortId);
        const res = await apiRequest<ForecastResponse>(
          `/manager/revenue-forecast?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load revenue forecast.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, horizonDays]);

  const maxDaily = data?.daily.length
    ? Math.max(...data.daily.map((d) => d.confirmedRevenue + d.estimatedRevenue), 1)
    : 1;

  return (
    <div id="revenue-forecast" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <LineChart className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Revenue & Occupancy Forecast
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Confirmed bookings + historical-pace-based estimates for the next {horizonDays} days.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-stone-300 p-0.5 text-xs">
          {([7, 30, 60, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setHorizonDays(d)}
              className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                horizonDays === d ? 'bg-[#0F2926] text-white' : 'text-stone-600'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-44 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No forecast data available.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Projected Revenue</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(data.projectedRevenue)}
              </p>
              <p className="mt-0.5 text-[10px] text-stone-500">
                Confirmed: {formatCurrencyExact(data.confirmedRevenue)} • Est:{' '}
                {formatCurrencyExact(data.estimatedFutureRevenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Expected Occupancy</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {data.expectedOccupancyPercent}%
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Expected Room Nights</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.expectedRoomNights}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Projected ADR</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(data.projectedAdr)}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
              Daily Forecast (Confirmed + Estimated)
            </p>
            <div className="mt-3 flex h-32 items-end gap-1 overflow-x-auto pb-1">
              {data.daily.map((d) => {
                const total = d.confirmedRevenue + d.estimatedRevenue;
                const pct = total > 0 ? Math.max(6, Math.round((total / maxDaily) * 100)) : 3;
                return (
                  <div
                    key={d.date}
                    className="flex min-w-[16px] flex-1 flex-col items-center gap-1"
                    title={`${d.date}: Confirmed ${formatCurrencyExact(
                      d.confirmedRevenue
                    )}, Est ${formatCurrencyExact(d.estimatedRevenue)} (${d.expectedOccupancyPercent}% occ)`}
                  >
                    <div style={{ height: `${pct}%` }} className="w-full rounded-t bg-[#0F2926]" />
                    <span className="text-[9px] text-stone-500">{d.date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-[11px] text-stone-600">
            <span className="font-semibold text-[#0F2926]">Assumptions & Coverage:</span>{' '}
            {data.assumptions}{' '}
            {data.historicalComparison.note}
          </div>
        </>
      )}
    </div>
  );
}
