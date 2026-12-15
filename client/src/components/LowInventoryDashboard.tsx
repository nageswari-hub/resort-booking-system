import { useEffect, useState } from 'react';
import { AlertOctagon } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';

interface LowInventoryAlert {
  roomTypeId: string;
  roomTypeName: string;
  date: string;
  totalRooms: number;
  activeRooms: number;
  sellableRooms: number;
  bookedRooms: number;
  blockedRooms: number;
  availableRooms: number;
  severity: 'critical' | 'low';
}

interface LowInventoryResponse {
  startDate: string;
  endDate: string;
  threshold: number;
  alerts: LowInventoryAlert[];
}

export function LowInventoryDashboard({
  resortId,
  roomTypes,
}: {
  resortId?: string;
  roomTypes: RoomType[];
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const sixDaysLater = new Date();
  sixDaysLater.setUTCDate(sixDaysLater.getUTCDate() + 6);

  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(sixDaysLater.toISOString().slice(0, 10));
  const [roomTypeId, setRoomTypeId] = useState('');
  const [threshold, setThreshold] = useState('2');
  const [data, setData] = useState<LowInventoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      setLoading(false);
      return;
    }
    const parsedThreshold = Number(threshold);
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 100) {
      setError('Threshold must be a whole number between 0 and 100.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          startDate,
          endDate,
          threshold: String(parsedThreshold),
        });
        if (resortId) params.set('resortId', resortId);
        if (roomTypeId) params.set('roomTypeId', roomTypeId);
        const res = await apiRequest<LowInventoryResponse>(
          `/manager/low-inventory?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load low-inventory alerts.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, startDate, endDate, roomTypeId, threshold]);

  return (
    <div id="low-inventory" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Low-Inventory Dashboard
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Room categories at or below {threshold} remaining sellable rooms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roomTypeId}
            onChange={(e) => setRoomTypeId(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            {roomTypes.map((rt) => (
              <option key={rt._id} value={rt._id}>
                {rt.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="w-20 rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
            title="Low-inventory threshold"
          />
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.alerts.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          All room categories are above the {threshold}-room threshold in this date range.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2 text-center">Total</th>
                <th className="py-2 px-2 text-center">Active</th>
                <th className="py-2 px-2 text-center">Sellable</th>
                <th className="py-2 px-2 text-center">Booked</th>
                <th className="py-2 px-2 text-center">Blocked</th>
                <th className="py-2 px-2 text-center">Available</th>
                <th className="py-2 pl-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.alerts.map((a, idx) => (
                <tr key={`${a.roomTypeId}-${a.date}-${idx}`} className="hover:bg-[#FAF8F5]">
                  <td className="py-2 pr-3 font-semibold text-[#0F2926]">{a.roomTypeName}</td>
                  <td className="py-2 px-2 text-stone-600">{a.date}</td>
                  <td className="py-2 px-2 text-center">{a.totalRooms}</td>
                  <td className="py-2 px-2 text-center">{a.activeRooms}</td>
                  <td className="py-2 px-2 text-center">{a.sellableRooms}</td>
                  <td className="py-2 px-2 text-center">{a.bookedRooms}</td>
                  <td className="py-2 px-2 text-center text-stone-500">{a.blockedRooms}</td>
                  <td className="py-2 px-2 text-center font-bold text-[#0F2926]">
                    {a.availableRooms}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        a.severity === 'critical'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {a.severity}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
