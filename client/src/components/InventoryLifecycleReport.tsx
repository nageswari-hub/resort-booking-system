import { useEffect, useState } from 'react';
import { BedDouble } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';

interface LifecycleRoomRow {
  roomId: string;
  roomNumber: string;
  floor: number;
  roomTypeName: string;
  isActive: boolean;
  housekeepingStatus: string;
  reason: string | null;
  statusUpdatedAt: string | null;
}

interface InventoryLifecycleResponse {
  totalRooms: number;
  activeRooms: number;
  inactiveRooms: number;
  maintenanceRooms: number;
  statusDistribution: Array<{ status: string; count: number }>;
  rooms: LifecycleRoomRow[];
}

export function InventoryLifecycleReport({
  resortId,
  roomTypes,
}: {
  resortId?: string;
  roomTypes: RoomType[];
}) {
  const [data, setData] = useState<InventoryLifecycleResponse | null>(null);
  const [roomTypeId, setRoomTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startDate && endDate && startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (resortId) params.set('resortId', resortId);
        if (roomTypeId) params.set('roomTypeId', roomTypeId);
        if (startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        }
        const res = await apiRequest<InventoryLifecycleResponse>(
          `/manager/inventory-lifecycle?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load inventory lifecycle report.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, roomTypeId, startDate, endDate]);

  const maxStatusCount = data?.statusDistribution.length
    ? Math.max(...data.statusDistribution.map((s) => s.count), 1)
    : 1;

  return (
    <div id="inventory-lifecycle" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BedDouble className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Room Inventory Lifecycle Report
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Physical room counts, status distribution, and recorded maintenance/inactive reasons.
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
        <div className="mt-4 h-36 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.totalRooms === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No rooms found matching your filters.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Total Physical</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">{data.totalRooms}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-emerald-700">Active</p>
              <p className="mt-1 text-lg font-bold text-emerald-900">{data.activeRooms}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-stone-100/80 p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-600">Inactive</p>
              <p className="mt-1 text-lg font-bold text-stone-800">{data.inactiveRooms}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-rose-700">Maintenance</p>
              <p className="mt-1 text-lg font-bold text-rose-900">{data.maintenanceRooms}</p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
              Status Distribution
            </p>
            {data.statusDistribution.map((s) => (
              <div key={s.status} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="capitalize font-medium text-stone-700">{s.status}</span>
                  <span className="font-bold text-[#0F2926]">{s.count}</span>
                </div>
                <div className="h-2 rounded-full bg-stone-200">
                  <div
                    style={{ width: `${Math.round((s.count / maxStatusCount) * 100)}%` }}
                    className="h-2 rounded-full bg-[#0F2926]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-2 pr-3">Room #</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2 text-center">Floor</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2">Recorded Reason</th>
                  <th className="py-2 pl-2 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.rooms.map((r) => (
                  <tr key={r.roomId} className="hover:bg-[#FAF8F5]">
                    <td className="py-2 pr-3 font-semibold text-[#0F2926]">Room {r.roomNumber}</td>
                    <td className="py-2 px-2 text-stone-600">{r.roomTypeName}</td>
                    <td className="py-2 px-2 text-center">{r.floor}</td>
                    <td className="py-2 px-2 capitalize">
                      {r.isActive ? r.housekeepingStatus : 'Inactive'}
                    </td>
                    <td className="py-2 px-2 text-stone-500">{r.reason || '—'}</td>
                    <td className="py-2 pl-2 text-right text-stone-500">
                      {r.statusUpdatedAt ? r.statusUpdatedAt.slice(0, 10) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
