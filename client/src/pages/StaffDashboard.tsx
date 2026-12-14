import { useEffect, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  ClipboardList,
  DoorOpen,
  LogIn,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import { formatDateShort } from '../lib/format';
import { Booking, RoomUnit, ServiceRequestItem } from '../types';

interface StaffOverview {
  activeResortId: string | null;
  resorts: Array<{ _id: string; name: string; location: string }>;
  bookings: Booking[];
  rooms: RoomUnit[];
  tickets: ServiceRequestItem[];
}

export function StaffDashboard() {
  const [data, setData] = useState<StaffOverview | null>(null);
  const [selectedResortId, setSelectedResortId] = useState<string>('');
  const [tab, setTab] = useState<'desk' | 'rooms' | 'tickets'>('desk');
  const [loading, setLoading] = useState(true);

  const loadOverview = async (resortId = selectedResortId) => {
    setLoading(true);
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<StaffOverview>(`/staff/overview${qs}`);
      setData(res);
      if (!selectedResortId && res.activeResortId) {
        setSelectedResortId(res.activeResortId);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleCheckIn = async (bookingId: string) => {
    await apiRequest(`/staff/bookings/${bookingId}/check-in`, { method: 'POST' });
    await loadOverview();
  };

  const handleCheckOut = async (bookingId: string) => {
    await apiRequest(`/staff/bookings/${bookingId}/check-out`, { method: 'POST' });
    await loadOverview();
  };

  const handleRoomStatus = async (
    roomId: string,
    housekeepingStatus: RoomUnit['housekeepingStatus']
  ) => {
    await apiRequest(`/staff/rooms/${roomId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ housekeepingStatus }),
    });
    await loadOverview();
  };

  const handleTicketStatus = async (
    ticketId: string,
    status: ServiceRequestItem['status']
  ) => {
    await apiRequest(`/staff/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadOverview();
  };

  const bookings = data?.bookings || [];
  const rooms = data?.rooms || [];
  const tickets = data?.tickets || [];

  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
  const inHouseCount = bookings.filter((b) => b.status === 'checked_in').length;
  const readyRoomsCount = rooms.filter((r) => r.housekeepingStatus === 'available').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;

  return (
    <DashboardShell
      badge="Dashboard 2 • Front-Desk & Operations"
      title="Resort Operations Control"
      subtitle="Coordinate guest check-ins, departures, housekeeping readiness, and concierge requests."
      actions={
        data?.resorts && (
          <select
            value={selectedResortId}
            onChange={(e) => {
              setSelectedResortId(e.target.value);
              loadOverview(e.target.value);
            }}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2926]"
          >
            <option value="">All Assigned Properties</option>
            {data.resorts.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name} ({r.location})
              </option>
            ))}
          </select>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Pending Arrivals"
          value={confirmedCount}
          subtitle="Confirmed reservations awaiting check-in"
          icon={<DoorOpen className="h-5 w-5" />}
        />
        <KpiCard
          label="In-House Guests"
          value={inHouseCount}
          subtitle="Currently checked in"
          icon={<Sparkles className="h-5 w-5" />}
          accent="gold"
        />
        <KpiCard
          label="Rooms Ready"
          value={`${readyRoomsCount} / ${rooms.length}`}
          subtitle="Clean & inspected"
          icon={<BedDouble className="h-5 w-5" />}
          accent="slate"
        />
        <KpiCard
          label="Active Service Tickets"
          value={openTicketsCount}
          subtitle="Concierge & housekeeping queue"
          icon={<ClipboardList className="h-5 w-5" />}
          accent="rose"
        />
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2">
        {[
          { id: 'desk', label: `Front Desk Queue (${bookings.length})` },
          { id: 'rooms', label: `Housekeeping Matrix (${rooms.length})` },
          { id: 'tickets', label: `Service Tickets (${tickets.length})` },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#0F2926] text-white'
                : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="mt-6 h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      ) : tab === 'desk' ? (
        <div className="mt-6 overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-5 py-3.5">Booking</th>
                <th className="px-5 py-3.5">Guest</th>
                <th className="px-5 py-3.5">Unit & Category</th>
                <th className="px-5 py-3.5">Stay Window</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Front-Desk Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {bookings.map((b) => {
                const guest = typeof b.guestId === 'object' ? b.guestId : null;
                return (
                  <tr key={b._id} className="hover:bg-stone-50/70">
                    <td className="px-5 py-4 font-mono text-xs font-bold text-[#9E7840]">
                      {b.bookingCode}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0F2926]">{guest?.fullName || 'Guest'}</p>
                      <p className="text-xs text-stone-500">{guest?.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-stone-800">Unit {b.roomId?.roomNumber}</p>
                      <p className="text-xs text-stone-500">{b.roomTypeId?.name}</p>
                    </td>
                    <td className="px-5 py-4 text-xs text-stone-600">
                      {formatDateShort(b.checkIn)} → {formatDateShort(b.checkOut)} ({b.nights}n)
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      {b.status === 'confirmed' && (
                        <button
                          onClick={() => handleCheckIn(b._id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Check In
                        </button>
                      )}
                      {b.status === 'checked_in' && (
                        <button
                          onClick={() => handleCheckOut(b._id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Check Out
                        </button>
                      )}
                      {b.status === 'checked_out' && (
                        <span className="text-xs text-stone-400">Completed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : tab === 'rooms' ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <div
              key={room._id}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Floor {room.floor}
                  </span>
                  <h3 className="text-lg font-bold text-[#0F2926]">Room {room.roomNumber}</h3>
                  <p className="text-xs text-stone-600">{room.roomTypeId?.name}</p>
                </div>
                <StatusBadge status={room.housekeepingStatus} />
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                {(['available', 'cleaning', 'dirty', 'maintenance'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => handleRoomStatus(room._id, status)}
                    disabled={room.housekeepingStatus === status}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                      room.housekeepingStatus === status
                        ? 'bg-[#0F2926] text-white'
                        : 'bg-[#FAF8F5] text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {tickets.map((t) => (
            <div
              key={t._id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9E7840]">
                      {t.category}
                    </span>
                    <StatusBadge status={t.priority} />
                  </div>
                  <StatusBadge status={t.status} />
                </div>
                <h3 className="mt-2 font-semibold text-[#0F2926]">{t.title}</h3>
                {t.notes && <p className="mt-1 text-xs text-stone-600">{t.notes}</p>}
                <p className="mt-2 text-xs text-stone-500">
                  Guest: {t.guestId?.fullName} • Room {t.roomId?.roomNumber || 'N/A'} (
                  {t.bookingId?.bookingCode})
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-3">
                {t.status !== 'in_progress' && t.status !== 'resolved' && (
                  <button
                    onClick={() => handleTicketStatus(t._id, 'in_progress')}
                    className="rounded-full bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                  >
                    Start Task
                  </button>
                )}
                {t.status !== 'resolved' && (
                  <button
                    onClick={() => handleTicketStatus(t._id, 'resolved')}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Resolved
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
