import { useEffect, useState } from 'react';
import { CalendarX } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface RoomTypeCancelRow {
  roomTypeId: string;
  name: string;
  category: string;
  totalBookings: number;
  cancelledCount: number;
  noShowCount: number;
  cancellationRate: number;
  noShowRate: number;
}

interface DailyCancelPoint {
  date: string;
  totalBookings: number;
  cancelledCount: number;
  noShowCount: number;
}

interface CancellationAnalyticsResponse {
  startDate: string;
  endDate: string;
  dateBasis: string;
  denominatorRule: string;
  totalBookings: number;
  cancelledCount: number;
  noShowCount: number;
  cancellationRate: number;
  noShowRate: number;
  byRoomType: RoomTypeCancelRow[];
  daily: DailyCancelPoint[];
}

export function CancellationAnalytics({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<CancellationAnalyticsResponse | null>(null);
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
        const res = await apiRequest<CancellationAnalyticsResponse>(
          `/manager/cancellation-analytics?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load cancellation analytics.');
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

  const maxDailyIssues = data?.daily.length
    ? Math.max(...data.daily.map((d) => d.cancelledCount + d.noShowCount), 1)
    : 1;

  return (
    <div id="cancellation-analytics" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarX className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Cancellation & No-Show Analytics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Rates calculated against all unique bookings with check-in in the selected UTC period.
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
        <div className="mt-4 h-44 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.totalBookings === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No bookings found in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">
                Total Bookings (Denominator)
              </p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.totalBookings}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
              <p className="text-[10px] font-semibold uppercase text-rose-700">Cancelled Bookings</p>
              <p className="mt-1 text-xl font-bold text-rose-900">
                {data.cancelledCount}{' '}
                <span className="text-xs font-semibold">({data.cancellationRate}%)</span>
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-[10px] font-semibold uppercase text-amber-700">No-Show Bookings</p>
              <p className="mt-1 text-xl font-bold text-amber-900">
                {data.noShowCount}{' '}
                <span className="text-xs font-semibold">({data.noShowRate}%)</span>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Date Basis</p>
              <p className="mt-1 text-xs font-semibold text-[#0F2926]">{data.dateBasis}</p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Breakdown by Room Type
              </p>
              <table className="mt-3 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                    <th className="py-2 pr-2">Room Type</th>
                    <th className="py-2 px-2 text-center">Total</th>
                    <th className="py-2 px-2 text-center">Cancelled</th>
                    <th className="py-2 pl-2 text-center">No-Show</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70">
                  {data.byRoomType.map((row) => (
                    <tr key={row.roomTypeId}>
                      <td className="py-2 pr-2 font-semibold text-[#0F2926]">{row.name}</td>
                      <td className="py-2 px-2 text-center">{row.totalBookings}</td>
                      <td className="py-2 px-2 text-center text-rose-700 font-semibold">
                        {row.cancelledCount} ({row.cancellationRate}%)
                      </td>
                      <td className="py-2 pl-2 text-center text-amber-700 font-semibold">
                        {row.noShowCount} ({row.noShowRate}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Daily Cancellations & No-Shows
              </p>
              <div className="mt-4 flex h-36 items-end gap-1.5 overflow-x-auto pb-1">
                {data.daily.map((d) => {
                  const combined = d.cancelledCount + d.noShowCount;
                  const pct = combined > 0 ? Math.max(10, Math.round((combined / maxDailyIssues) * 100)) : 4;
                  return (
                    <div
                      key={d.date}
                      className="group flex min-w-[20px] flex-1 flex-col items-center gap-1"
                      title={`${d.date}: ${d.cancelledCount} cancelled, ${d.noShowCount} no-show`}
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-md ${
                          combined > 0 ? 'bg-rose-600' : 'bg-stone-300'
                        }`}
                      />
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
