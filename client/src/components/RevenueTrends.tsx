import { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface DailyPoint {
  date: string;
  revenue: number;
  bookings: number;
}

interface WeeklyPoint {
  week: string;
  revenue: number;
  bookings: number;
}

interface RevenueTrendsResponse {
  startDate: string;
  endDate: string;
  revenueRule: string;
  totalRevenue: number;
  totalBookings: number;
  previousPeriodTotalRevenue: number | null;
  changePercentage: number | null;
  daily: DailyPoint[];
  weekly: WeeklyPoint[];
}

export function RevenueTrends({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<RevenueTrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ startDate, endDate });
        if (resortId) params.set('resortId', resortId);
        const res = await apiRequest<RevenueTrendsResponse>(`/manager/revenue-trends?${params.toString()}`);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load revenue trends.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, startDate, endDate]);

  const maxDaily = data?.daily.length ? Math.max(...data.daily.map((d) => d.revenue), 1) : 1;
  const maxWeekly = data?.weekly.length ? Math.max(...data.weekly.map((w) => w.revenue), 1) : 1;

  return (
    <div id="revenue-trends" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Historical Revenue Trends
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Daily and weekly booking revenue (non-cancelled bookings by check-in date).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <span className="text-xs text-stone-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-48 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.daily.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No non-cancelled booking revenue recorded in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Period Revenue</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(data.totalRevenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Bookings Counted</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.totalBookings}</p>
            </div>
            {data.previousPeriodTotalRevenue !== null && (
              <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
                <p className="text-[10px] font-semibold uppercase text-stone-500">
                  vs. Previous Period
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <p className="text-xl font-bold text-[#0F2926]">
                    {formatCurrencyExact(data.previousPeriodTotalRevenue)}
                  </p>
                  {data.changePercentage !== null && (
                    <span
                      className={`text-xs font-bold ${
                        data.changePercentage >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {data.changePercentage >= 0 ? '+' : ''}
                      {data.changePercentage}%
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Daily Revenue Trend */}
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Daily Revenue Trend
              </p>
              <div className="mt-4 flex h-40 items-end gap-1.5 overflow-x-auto pb-1">
                {data.daily.map((d) => {
                  const pct = Math.max(6, Math.round((d.revenue / maxDaily) * 100));
                  return (
                    <div
                      key={d.date}
                      className="group flex min-w-[20px] flex-1 flex-col items-center gap-1"
                      title={`${d.date}: ${formatCurrencyExact(d.revenue)} (${d.bookings} bookings)`}
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full rounded-t-md bg-[#0F2926] transition-all group-hover:bg-[#9E7840]"
                      />
                      <span className="text-[9px] text-stone-500">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weekly Revenue Trend */}
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Weekly Revenue Trend
              </p>
              <div className="mt-4 flex h-40 items-end gap-2 overflow-x-auto pb-1">
                {data.weekly.map((w) => {
                  const pct = Math.max(6, Math.round((w.revenue / maxWeekly) * 100));
                  return (
                    <div
                      key={w.week}
                      className="group flex min-w-[36px] flex-1 flex-col items-center gap-1"
                      title={`${w.week}: ${formatCurrencyExact(w.revenue)} (${w.bookings} bookings)`}
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full rounded-t-md bg-[#9E7840] transition-all group-hover:bg-[#0F2926]"
                      />
                      <span className="text-[9px] text-stone-500">{w.week}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
