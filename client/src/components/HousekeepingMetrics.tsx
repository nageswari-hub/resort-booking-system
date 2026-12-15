import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface HousekeepingMetricsResponse {
  startDate: string;
  endDate: string;
  measurementRule: string;
  totalCleaned: number;
  totalInspected: number;
  incompleteRecords: number;
  avgCleaningTurnaroundMinutes: number;
  avgInspectionTurnaroundMinutes: number;
  byRoomType: Array<{ roomTypeId: string; name: string; cleaned: number; inspected: number; incomplete: number }>;
  daily: Array<{ date: string; count: number }>;
}

export function HousekeepingMetrics({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<HousekeepingMetricsResponse | null>(null);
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
        const res = await apiRequest<HousekeepingMetricsResponse>(
          `/manager/housekeeping-metrics?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load housekeeping metrics.');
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

  const maxDaily = data?.daily.length ? Math.max(...data.daily.map((d) => d.count), 1) : 1;

  return (
    <div id="housekeeping-metrics" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Housekeeping Turnover Metrics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Rooms cleaned & inspected, turnaround times, and incomplete records.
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
        <div className="mt-4 h-40 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || (data.totalCleaned === 0 && data.incompleteRecords === 0) ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No housekeeping turnover events recorded in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Cleaned</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">{data.totalCleaned}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Inspected</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">{data.totalInspected}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Avg Clean</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">
                {data.avgCleaningTurnaroundMinutes}m
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Avg Inspect</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">
                {data.avgInspectionTurnaroundMinutes}m
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-amber-700">Incomplete</p>
              <p className="mt-1 text-lg font-bold text-amber-900">{data.incompleteRecords}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">By Room Type</p>
              <table className="mt-2 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                    <th className="py-1.5 pr-2">Category</th>
                    <th className="py-1.5 px-2 text-center">Cleaned</th>
                    <th className="py-1.5 px-2 text-center">Inspected</th>
                    <th className="py-1.5 pl-2 text-center">Incomplete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70">
                  {data.byRoomType.map((rt) => (
                    <tr key={rt.roomTypeId}>
                      <td className="py-1.5 pr-2 font-semibold text-[#0F2926]">{rt.name}</td>
                      <td className="py-1.5 px-2 text-center">{rt.cleaned}</td>
                      <td className="py-1.5 px-2 text-center">{rt.inspected}</td>
                      <td className="py-1.5 pl-2 text-center text-amber-700">{rt.incomplete}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Daily Turnover Trend
              </p>
              <div className="mt-3 flex h-28 items-end gap-1 overflow-x-auto pb-1">
                {data.daily.map((d) => {
                  const pct = Math.max(8, Math.round((d.count / maxDaily) * 100));
                  return (
                    <div
                      key={d.date}
                      className="flex min-w-[16px] flex-1 flex-col items-center gap-1"
                      title={`${d.date}: ${d.count} turnovers`}
                    >
                      <div style={{ height: `${pct}%` }} className="w-full rounded-t bg-[#0F2926]" />
                      <span className="text-[9px] text-stone-500">{d.date.slice(5)}</span>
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
