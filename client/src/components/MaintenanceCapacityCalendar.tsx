import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Wrench } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';

interface MaintenanceRoomItem {
  roomId: string;
  roomNumber: string;
  floor: number;
  roomTypeName: string;
  status: string;
  isActive: boolean;
  notes: string;
  hasBookingConflict: boolean;
  overlappingBookings: string[];
}

interface DailyCapacityItem {
  date: string;
  totalRooms: number;
  availableRooms: number;
  bookedRooms: number;
  maintenanceBlockedRooms: number;
}

interface MaintenanceCalendarResponse {
  startDate: string;
  endDate: string;
  maintenanceRooms: MaintenanceRoomItem[];
  dailyCapacity: DailyCapacityItem[];
}

export function MaintenanceCapacityCalendar({
  resortId,
  roomTypes,
}: {
  resortId?: string;
  roomTypes: RoomType[];
}) {
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roomTypeId, setRoomTypeId] = useState('');
  const [data, setData] = useState<MaintenanceCalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const getWindow = () => {
    const base = new Date(`${anchorDate}T00:00:00.000Z`);
    if (viewMode === 'week') {
      const start = new Date(base);
      start.setUTCDate(start.getUTCDate() - base.getUTCDay());
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
    }
    const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1));
    const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0));
    return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
  };

  const { start: winStart, end: winEnd } = getWindow();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ startDate: winStart, endDate: winEnd });
        if (resortId) params.set('resortId', resortId);
        if (roomTypeId) params.set('roomTypeId', roomTypeId);
        const res = await apiRequest<MaintenanceCalendarResponse>(
          `/manager/maintenance-calendar?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load maintenance calendar.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, winStart, winEnd, roomTypeId]);

  const navigate = (dir: -1 | 1) => {
    const d = new Date(`${anchorDate}T00:00:00.000Z`);
    if (viewMode === 'week') d.setUTCDate(d.getUTCDate() + dir * 7);
    else d.setUTCMonth(d.getUTCMonth() + dir);
    setAnchorDate(d.toISOString().slice(0, 10));
  };

  return (
    <div id="maintenance-calendar" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Maintenance Capacity Calendar
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {winStart} → {winEnd} • Available, booked, and maintenance-blocked inventory.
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
          <div className="inline-flex rounded-full border border-stone-300 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                viewMode === 'week' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                viewMode === 'month' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
              }`}
            >
              Month
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-full border border-stone-300 p-1.5 hover:bg-stone-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date().toISOString().slice(0, 10))}
            className="rounded-full border border-[#0F2926] bg-[#0F2926] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            className="rounded-full border border-stone-300 p-1.5 hover:bg-stone-100 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-40 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No maintenance data available.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
            {data.dailyCapacity.map((d) => (
              <div
                key={d.date}
                className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-2.5 text-[11px]"
              >
                <p className="font-bold text-[#0F2926]">{d.date.slice(5)}</p>
                <p className="mt-1 text-emerald-700">Avail: {d.availableRooms}</p>
                <p className="text-amber-700">Booked: {d.bookedRooms}</p>
                <p className="text-rose-700">Maint: {d.maintenanceBlockedRooms}</p>
              </div>
            ))}
          </div>

          {data.maintenanceRooms.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Maintenance / Blocked Rooms ({data.maintenanceRooms.length})
              </p>
              {data.maintenanceRooms.map((r) => (
                <div
                  key={r.roomId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#0F2926]">
                      Room {r.roomNumber} ({r.roomTypeName})
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Floor {r.floor} • Status: {r.status}
                      {r.notes ? ` • ${r.notes}` : ''}
                    </p>
                  </div>
                  {r.hasBookingConflict && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-800">
                      Booking Conflict ({r.overlappingBookings.join(', ')})
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
