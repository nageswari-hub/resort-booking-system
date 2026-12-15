import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface LeadTimeSegment {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

interface LeadTimeResponse {
  startDate: string;
  endDate: string;
  leadTimeRule: string;
  totalBookings: number;
  averageLeadDays: number;
  segments: LeadTimeSegment[];
}

export function LeadTimeReport({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<LeadTimeResponse | null>(null);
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
        const res = await apiRequest<LeadTimeResponse>(
          `/manager/lead-time-report?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load lead-time report.');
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

  const topSegment = data?.segments.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    data.segments[0]
  );

  return (
    <div id="lead-time-report" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Booking Lead-Time Segmentation
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Days between booking creation and scheduled check-in (UTC) for non-cancelled bookings.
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
          No eligible bookings found in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Eligible Bookings</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.totalBookings}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Average Lead Time</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.averageLeadDays} days</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Top Segment</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {topSegment ? `${topSegment.label} (${topSegment.percentage}%)` : '—'}
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3">
            {data.segments.map((seg) => (
              <div key={seg.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F2926]">{seg.label}</span>
                  <span className="text-stone-600">
                    <span className="font-bold text-[#0F2926]">{seg.count}</span> bookings ({seg.percentage}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-stone-200">
                  <div
                    style={{ width: `${Math.min(100, seg.percentage)}%` }}
                    className="h-2.5 rounded-full bg-[#0F2926] transition-all"
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
