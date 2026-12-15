import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface PickupDay {
  date: string;
  reservations: number;
}

interface PickupPaceResponse {
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  windowDays: number;
  pickupRule: string;
  currentTotal: number;
  previousTotal: number;
  paceDelta: number;
  paceChangePercentage: number | null;
  daily: PickupDay[];
}

export function BookingPickupPace({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<PickupPaceResponse | null>(null);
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
        const res = await apiRequest<PickupPaceResponse>(`/manager/booking-pickup-pace?${params.toString()}`);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load booking pickup pace.');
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

  const maxDaily = data?.daily.length ? Math.max(...data.daily.map((d) => d.reservations), 1) : 1;

  return (
    <div id="booking-pickup-pace" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Booking Pickup Pace Report
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Reservations created (UTC) compared against the preceding equivalent lead-time window.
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
      ) : !data || (data.currentTotal === 0 && data.previousTotal === 0) ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No non-cancelled reservations created in this window or the preceding {data?.windowDays ?? 30}-day window.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">
                Current Window ({data.startDate} → {data.endDate})
              </p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.currentTotal} reservations</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">
                Previous Window ({data.previousStartDate} → {data.previousEndDate})
              </p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.previousTotal} reservations</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Pickup Pace Delta</p>
              <div className="mt-1 flex items-baseline gap-2">
                <p
                  className={`text-xl font-bold ${
                    data.paceDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {data.paceDelta >= 0 ? `+${data.paceDelta}` : data.paceDelta}
                </p>
                {data.paceChangePercentage !== null && (
                  <span
                    className={`text-xs font-semibold ${
                      data.paceDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    ({data.paceChangePercentage >= 0 ? '+' : ''}
                    {data.paceChangePercentage}%)
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
              Daily Reservation Pickup (Current Window)
            </p>
            <div className="mt-4 flex h-36 items-end gap-1.5 overflow-x-auto pb-1">
              {data.daily.map((d) => {
                const pct = Math.max(8, Math.round((d.reservations / maxDaily) * 100));
                return (
                  <div
                    key={d.date}
                    className="group flex min-w-[22px] flex-1 flex-col items-center gap-1"
                    title={`${d.date}: ${d.reservations} reservations`}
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
        </>
      )}
    </div>
  );
}
