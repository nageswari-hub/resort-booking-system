import { useEffect, useState } from 'react';
import { GitCompare } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface CategoryConversionRow {
  roomTypeId: string;
  name: string;
  totalBookings: number;
  confirmedCount: number;
  pendingCount: number;
  cancelledCount: number;
  conversionRate: number;
}

interface ConversionResponse {
  startDate: string;
  endDate: string;
  definitionNote: string;
  totalBookings: number;
  confirmedCount: number;
  pendingCount: number;
  cancelledCount: number;
  conversionRate: number;
  previousPeriodConversionRate: number | null;
  byCategory: CategoryConversionRow[];
}

export function BookingConversionAnalytics({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<ConversionResponse | null>(null);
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
        const res = await apiRequest<ConversionResponse>(
          `/manager/booking-conversion?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load booking conversion analytics.');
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

  return (
    <div id="booking-conversion" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GitCompare className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Booking Conversion Analytics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Confirmed/completed bookings vs. pending and cancelled bookings (no separate enquiry model exists).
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
        <div className="mt-4 h-36 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.totalBookings === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No booking records found in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Total Bookings</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">{data.totalBookings}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-emerald-700">Confirmed / Stayed</p>
              <p className="mt-1 text-lg font-bold text-emerald-900">
                {data.confirmedCount} ({data.conversionRate}%)
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-amber-700">Pending</p>
              <p className="mt-1 text-lg font-bold text-amber-900">{data.pendingCount}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-rose-700">Cancelled</p>
              <p className="mt-1 text-lg font-bold text-rose-900">{data.cancelledCount}</p>
            </div>
          </div>

          {data.byCategory.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 px-2 text-center">Total</th>
                    <th className="py-2 px-2 text-center">Confirmed</th>
                    <th className="py-2 px-2 text-center">Pending</th>
                    <th className="py-2 px-2 text-center">Cancelled</th>
                    <th className="py-2 pl-2 text-right">Conversion %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.byCategory.map((c) => (
                    <tr key={c.roomTypeId} className="hover:bg-[#FAF8F5]">
                      <td className="py-2 pr-3 font-semibold text-[#0F2926]">{c.name}</td>
                      <td className="py-2 px-2 text-center">{c.totalBookings}</td>
                      <td className="py-2 px-2 text-center text-emerald-700">{c.confirmedCount}</td>
                      <td className="py-2 px-2 text-center text-amber-700">{c.pendingCount}</td>
                      <td className="py-2 px-2 text-center text-rose-700">{c.cancelledCount}</td>
                      <td className="py-2 pl-2 text-right font-bold text-[#0F2926]">
                        {c.conversionRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
