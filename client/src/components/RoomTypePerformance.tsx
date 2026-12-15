import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface RoomTypePerfRow {
  roomTypeId: string;
  name: string;
  category: string;
  activeRooms: number;
  nightsSold: number;
  bookingsCount: number;
  occupancyPercentage: number;
  adr: number;
  totalRevenue: number;
}

interface RoomTypePerfResponse {
  startDate: string;
  endDate: string;
  windowDays: number;
  roomTypes: RoomTypePerfRow[];
}

export function RoomTypePerformance({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<RoomTypePerfResponse | null>(null);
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
        const res = await apiRequest<RoomTypePerfResponse>(
          `/manager/room-type-performance?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load room-type performance.');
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

  const rows = data?.roomTypes ?? [];
  const maxAdr = rows.length ? Math.max(...rows.map((r) => r.adr), 1) : 1;
  const maxRev = rows.length ? Math.max(...rows.map((r) => r.totalRevenue), 1) : 1;

  return (
    <div id="room-type-performance" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Room-Type Performance Comparison
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Occupancy %, Average Daily Rate (ADR), and total revenue by room category.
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
      ) : rows.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No room types found for this resort.
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  <th className="py-2.5 pr-3">Room Type</th>
                  <th className="py-2.5 px-2 text-center">Active Rooms</th>
                  <th className="py-2.5 px-2 text-center">Nights Sold</th>
                  <th className="py-2.5 px-2 text-center">Occupancy %</th>
                  <th className="py-2.5 px-2 text-right">ADR</th>
                  <th className="py-2.5 pl-2 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((row) => (
                  <tr key={row.roomTypeId} className="hover:bg-[#FAF8F5]">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#0F2926]">{row.name}</p>
                      <p className="text-[11px] capitalize text-stone-500">{row.category}</p>
                    </td>
                    <td className="py-2.5 px-2 text-center">{row.activeRooms}</td>
                    <td className="py-2.5 px-2 text-center">{row.nightsSold}</td>
                    <td className="py-2.5 px-2 text-center font-semibold text-[#0F2926]">
                      {row.occupancyPercentage}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#0F2926]">
                      {formatCurrencyExact(row.adr)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-bold text-[#0F2926]">
                      {formatCurrencyExact(row.totalRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">Occupancy %</p>
              {rows.map((row) => (
                <div key={row.roomTypeId} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="truncate font-medium text-stone-700">{row.name}</span>
                    <span className="font-bold text-[#0F2926]">{row.occupancyPercentage}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-200">
                    <div
                      style={{ width: `${Math.min(100, row.occupancyPercentage)}%` }}
                      className="h-2 rounded-full bg-[#0F2926]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">ADR</p>
              {rows.map((row) => (
                <div key={row.roomTypeId} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="truncate font-medium text-stone-700">{row.name}</span>
                    <span className="font-bold text-[#0F2926]">{formatCurrencyExact(row.adr)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-200">
                    <div
                      style={{ width: `${Math.round((row.adr / maxAdr) * 100)}%` }}
                      className="h-2 rounded-full bg-[#9E7840]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">Total Revenue</p>
              {rows.map((row) => (
                <div key={row.roomTypeId} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="truncate font-medium text-stone-700">{row.name}</span>
                    <span className="font-bold text-[#0F2926]">
                      {formatCurrencyExact(row.totalRevenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-200">
                    <div
                      style={{ width: `${Math.round((row.totalRevenue / maxRev) * 100)}%` }}
                      className="h-2 rounded-full bg-emerald-700"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
