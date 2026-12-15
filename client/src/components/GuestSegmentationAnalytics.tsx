import { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface GuestSegmentRow {
  key: 'first_time' | 'returning' | 'frequent' | 'cancelled_only';
  label: string;
  criteria: string;
  uniqueGuests: number;
  bookingsCount: number;
  avgBookingValue: number;
  percentage: number;
}

interface GuestSegmentationResponse {
  startDate: string;
  endDate: string;
  totalUniqueGuests: number;
  segments: GuestSegmentRow[];
}

export function GuestSegmentationAnalytics({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setUTCDate(ninetyDaysAgo.getUTCDate() - 89);

  const [startDate, setStartDate] = useState(ninetyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<GuestSegmentationResponse | null>(null);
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
        const res = await apiRequest<GuestSegmentationResponse>(
          `/manager/guest-segmentation?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load guest segmentation.');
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
    <div id="guest-segmentation" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Guest Segmentation Analytics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Aggregated guest booking patterns within your resort (no guest PII exposed).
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
      ) : !data || data.totalUniqueGuests === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No guest booking activity recorded in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
            <p className="text-[10px] font-semibold uppercase text-stone-500">Total Unique Guests</p>
            <p className="mt-1 text-2xl font-bold text-[#0F2926]">{data.totalUniqueGuests}</p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.segments.map((seg) => (
              <div
                key={seg.key}
                className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0F2926]">{seg.label}</span>
                  <span className="font-bold text-[#0F2926]">
                    {seg.uniqueGuests} guests ({seg.percentage}%)
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">{seg.criteria}</p>
                <div className="h-2 w-full rounded-full bg-stone-200">
                  <div
                    style={{ width: `${Math.min(100, seg.percentage)}%` }}
                    className="h-2 rounded-full bg-[#0F2926]"
                  />
                </div>
                <p className="text-[11px] text-stone-600">
                  {seg.bookingsCount} bookings • Avg Value:{' '}
                  <span className="font-semibold text-[#0F2926]">
                    {formatCurrencyExact(seg.avgBookingValue)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
