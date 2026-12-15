import { useEffect, useState, useMemo, useRef } from 'react';
import {
  BedDouble,
  Bell,
  CheckCircle2,
  ClipboardList,
  DoorOpen,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Sparkles,
  Search,
  X,
  Filter,
  User,
  Calendar,
  ArrowRight,
  ArrowLeft,
  UserPlus,
  Flag,
  Edit2,
  Save,
  Layers,
  Building2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { ShiftHandover } from '../components/ShiftHandover';
import { StaffActivityLog } from '../components/StaffActivityLog';
import { useAuth } from '../context/AuthContext';
import { staffGreeting } from '../lib/staffGreeting';
import { overdueCheckouts, overdueItems, type CheckoutDeadline } from '../lib/overdueCheckouts';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import { formatDateShort } from '../lib/format';
import { Booking, RoomUnit, ServiceRequestItem } from '../types';

interface StaffUser {
  _id: string;
  assignedResortId?: string;
  fullName: string;
  email: string;
}

type BookingDetails = Pick<Booking, '_id' | 'bookingCode' | 'checkIn' | 'checkOut' | 'status' | 'guestsCount' | 'lateCheckoutStatus' | 'requestedCheckoutTime'> & {
  guestId: string | { fullName: string; email?: string; phone?: string } | null;
  roomId: { roomNumber: string } | null;
  roomTypeId: { name: string } | null;
};

interface GuestRequest {
  _id: string;
  bookingCode: string;
  guestId: { fullName: string } | null;
  specialRequests: string;
  specialRequestsFulfilled?: boolean;
}

interface StaffOverview {
  checkoutDeadlines: CheckoutDeadline[];
  ticketDeadlines: Array<Pick<ServiceRequestItem, '_id' | 'priority'> & { due: string; assignee?: string }>;
  lateCheckouts: Array<Pick<GuestRequest, '_id' | 'guestId' | 'bookingCode'> & {
    checkOut: string;
    requestedCheckoutTime: string;
    lateCheckoutStatus: 'pending' | 'approved' | 'rejected';
    roomId: Pick<RoomUnit, 'roomNumber'> | null;
  }>;
  earlyCheckIns: Array<Pick<GuestRequest, '_id' | 'guestId' | 'bookingCode'> & {
    checkIn: string;
    requestedArrivalTime: string;
    earlyCheckInStatus: 'pending' | 'approved' | 'rejected';
    roomId: Pick<RoomUnit, 'roomNumber' | 'housekeepingStatus' | 'isActive'> | null;
  }>;
  specialRequests: GuestRequest[];
  upcomingArrivals: BookingDetails[];
  upcomingDepartures: BookingDetails[];
  operations: {
    expectedArrivals: number;
    expectedDepartures: number;
    checkIns: number;
    checkouts: number;
    pendingTickets: number;
  };
  activeResortId: string | null;
  notifications: { key: string; message: string; read: boolean; due?: string }[];
  resorts: Array<{ _id: string; name: string; location: string }>;
  bookings: Booking[];
  rooms: RoomUnit[];
  cleaningItems: string[];
  occupancy: Record<RoomUnit['housekeepingStatus'] | 'total' | 'percentage', number>;
  tickets: ServiceRequestItem[];
  staffUsers: StaffUser[];
  roomOptions: { types: { id: string; name: string }[]; floors: number[]; maxGuests: number };
}

const emptyRoomFilters = { roomStatus: '', roomFloor: '', roomType: '', roomGuests: '' };

interface FilterState extends Readonly<typeof emptyRoomFilters> {
  search: string;
  status: string;
  view: string;
  ticketAssignee: string;
  ticketPriority: string;
  ticketStatus: string;
}

type RoomChange = Partial<Pick<RoomUnit, 'housekeepingStatus' | 'notes' | 'assignedTo'>> |
  { cleaningItem: string; checked: boolean };

interface RoomCardProps {
  room: RoomUnit;
  onReport: (room: RoomUnit) => void;
  staffUsers: StaffUser[];
  cleaningItems: string[];
  onUpdate: (roomId: string, changes: RoomChange) => Promise<void>;
}

function RoomCard({ room, staffUsers, cleaningItems, onUpdate, onReport }: RoomCardProps) {
  const [saving, setSaving] = useState(false);
  const [roomError, setRoomError] = useState('');
  const completed = room.cleaningChecklist ?? [];
  const cleaning = room.housekeepingStatus === 'cleaning';
  const complete = cleaningItems.length > 0 && cleaningItems.every(item => completed.includes(item));
  const resortId = typeof room.resortId === 'string' ? room.resortId : room.resortId?._id;
  const staff = staffUsers.filter(user => user.assignedResortId === resortId);
  const assignee = staff.find(user => user._id === room.assignedTo);
  const saveRoom = async (changes: RoomChange) => {
    setSaving(true);
    setRoomError('');
    try {
      await onUpdate(room._id, changes);
    } catch (error) {
      setRoomError(error instanceof Error ? error.message : 'Could not update this room.');
    } finally {
      setSaving(false);
    }
  };
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesInput, setNotesInput] = useState(room.notes || '');

  const handleSaveNotes = () => {
    saveRoom({ notes: notesInput });
    setEditingNotes(false);
  };

  const handleCancelNotes = () => {
    setNotesInput(room.notes || '');
    setEditingNotes(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSaveNotes();
    } else if (e.key === 'Escape') {
      handleCancelNotes();
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
            Floor {room.floor}
          </span>
          <h3 className="text-lg font-bold text-[#0F2926]">Room {room.roomNumber}</h3>
          <p className="text-xs text-stone-600">{room.roomTypeId?.name}
            {room.roomTypeId?.maxGuests && ` · Up to ${room.roomTypeId.maxGuests} guests`}
          </p>
        </div>
        <StatusBadge status={room.housekeepingStatus} />
      </div>

      {(room.housekeepingStatus === 'dirty' || room.housekeepingStatus === 'cleaning') && (
        <div className="mt-4 border-t border-stone-100 pt-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-stone-600">
            Cleaning task
            <StatusBadge status={room.housekeepingStatus === 'cleaning' ? 'in_progress' : room.assignedTo ? 'assigned' : 'pending'} />
          </div>
          {room.housekeepingStatus === 'dirty' || room.assignedTo ? (
            <select
              aria-label={`Cleaning staff for room ${room.roomNumber}`}
              disabled={saving || !staff.length}
              value={assignee?._id || ''}
              onChange={event => saveRoom({ assignedTo: event.target.value })}
              className="mt-2 w-full cursor-pointer rounded-full border border-stone-300 bg-white px-3 py-2 text-sm text-[#0F2926] disabled:opacity-60"
            >
              <option value="" disabled>{!staff.length ? 'No staff available' : room.assignedTo ? 'Reassign cleaning' : 'Assign cleaning'}</option>
              {staff.map(user => <option key={user._id} value={user._id}>{user.fullName}</option>)}
            </select>
          ) : <p className="mt-2 text-sm text-stone-500">Unassigned</p>}
          {cleaning && (
            <fieldset disabled={saving} className="mt-4 space-y-2 text-sm text-stone-700">
              <legend className="mb-2 text-xs font-semibold text-stone-600">
                Cleaning checklist · {completed.length}/{cleaningItems.length}
              </legend>
              {cleaningItems.map(item => (
                <label key={item} className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" className="h-4 w-4 accent-emerald-800"
                    checked={completed.includes(item)}
                    onChange={e => saveRoom({ cleaningItem: item, checked: e.target.checked })} />
                  {item}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}
      {roomError && <p role="alert" className="mt-2 text-xs text-rose-700">{roomError}</p>}

      {/* Notes Section */}
      <div className="mt-4 border-t border-stone-100 pt-3">
        {editingNotes ? (
          <div className="flex flex-col gap-2">
            <textarea
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleSaveNotes}
              autoFocus
              maxLength={300}
              rows={2}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white text-[#0F2926] placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent resize-none"
              placeholder="Add housekeeping notes..."
            />
            <div className="flex items-center gap-2">
              <button
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
              <button
                onClick={handleCancelNotes}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex-1 min-w-0">
              {room.notes ? (
                <p className="text-sm text-stone-700 line-clamp-2">{room.notes}</p>
              ) : (
                <p className="text-sm text-stone-400 italic">No notes</p>
              )}
            </div>
            <button
              onClick={() => {
                setNotesInput(room.notes || '');
                setEditingNotes(true);
              }}
              className="ml-3 inline-flex items-center justify-center rounded-full p-1.5 text-stone-400 hover:text-[#0F2926] hover:bg-stone-100 transition-colors cursor-pointer"
              aria-label="Edit notes"
            >
              <Edit2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
        {(['available', 'cleaning', 'dirty', 'maintenance'] as const).map((status) => (
          <button
            key={status}
            onClick={() => saveRoom({ housekeepingStatus: status })}
            disabled={saving || room.housekeepingStatus === status ||
              (cleaning && status === 'dirty') ||
              (status === 'available' && (room.housekeepingStatus === 'dirty' || (cleaning && !complete)))}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
              room.housekeepingStatus === status
                ? 'bg-[#0F2926] text-white'
                : 'bg-[#FAF8F5] text-stone-600 hover:bg-stone-200 disabled:opacity-50 disabled:cursor-not-allowed'
            }`}
          >
            {cleaning && status === 'available' ? 'Complete cleaning' : status}
          </button>
        ))}
      </div>
      <button type="button" aria-haspopup="dialog" onClick={() => onReport(room)}
        className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F2926] hover:underline">
        <AlertCircle className="h-4 w-4" /> Report maintenance issue
      </button>
    </div>
  );
}

const ticketPriorities = ['low', 'normal', 'high', 'urgent'] as const;

export function StaffDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<StaffOverview | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const greeting = staffGreeting(user, data?.resorts, now);
  const [selectedResortId, setSelectedResortId] = useState<string>('');
  const [tab, setTab] = useState<'desk' | 'rooms' | 'tickets' | 'requests' | 'early' | 'late' | 'handover' | 'activity'>('desk');
  const [requestError, setRequestError] = useState('');
  const reportDialog = useRef<HTMLDialogElement>(null);
  const [reportRoom, setReportRoom] = useState<RoomUnit | null>(null);
  const [reportError, setReportError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    status: '',
    view: '',
    ticketAssignee: '',
    ticketPriority: '',
    ticketStatus: '',
    ...emptyRoomFilters,
  });

  // Confirmation dialog state
  const [details, setDetails] = useState<BookingDetails | null>(null);
  const detailsDialog = useRef<HTMLDialogElement>(null);
  const viewDetails = (booking: BookingDetails) => (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        setDetails(booking);
        detailsDialog.current?.showModal();
      }}
      className="cursor-pointer whitespace-nowrap rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold text-[#0F2926] hover:bg-stone-100"
    >
      View Details
    </button>
  );
  const [pendingCheckIn, setPendingCheckIn] = useState<Booking | null>(null);
  const [pendingCheckOut, setPendingCheckOut] = useState<Booking | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const latestRequest = useRef(0);
  const loadOverview = async (resortId = selectedResortId, current = filters) => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (resortId) params.set('resortId', resortId);
      for (const [key, value] of Object.entries(current)) {
        if (value) params.set(key, value);
      }
      const res = await apiRequest<StaffOverview>(`/staff/overview?${params}`);
      if (requestId !== latestRequest.current) return;
      setData(res);
      if (!resortId && res.activeResortId) setSelectedResortId(res.activeResortId);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  };

  const updateFilters = (changes: Partial<FilterState>, resortId = selectedResortId) => {
    const next = { ...filters, ...changes };
    setFilters(next);
    loadOverview(resortId, next);
  };
  const handleFilterChange = (key: keyof FilterState, value: string) => updateFilters({ [key]: value });
  const clearFilters = () => updateFilters({ search: '', status: '', view: '' });
  const clearRoomFilters = () => updateFilters(emptyRoomFilters);

  const hasActiveFilters = filters.search || filters.status || filters.view;
  const hasActiveTicketFilters = filters.ticketAssignee || filters.ticketPriority || filters.ticketStatus;
  const hasActiveRoomFilters = filters.roomStatus || filters.roomFloor || filters.roomType || filters.roomGuests;

  const operationsDay = now.toISOString().slice(0, 10);
  const [exportDate, setExportDate] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  async function downloadOperations() {
    const date = exportDate ?? operationsDay;
    setExporting(true);
    setExportError('');
    try {
      const params = new URLSearchParams({ date, resortId: selectedResortId });
      const csv = await apiRequest<Blob>(`/staff/daily-operations.csv?${params}`);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(csv);
      link.download = `daily-operations-${date}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setExportError('Could not download the report. Please try again.');
    } finally {
      setExporting(false);
    }
  }
  const ticketFilters = useRef<HTMLDivElement>(null);
  const overdueTickets = overdueItems(data?.ticketDeadlines ?? [], now);
  const ticketDelays = new Map(overdueTickets.map(ticket => [ticket._id, ticket.duration]));
  useEffect(() => {
    loadOverview();
  }, [operationsDay]);
  useEffect(() => {
    if (filters.ticketStatus === 'overdue' && !loading) loadOverview();
  }, [now.getTime()]);

  const handleCheckIn = (booking: Booking) => {
    setPendingCheckIn(booking);
  };

  const handleCheckOut = (booking: Booking) => {
    setPendingCheckOut(booking);
  };

  const confirmCheckIn = async () => {
    if (!pendingCheckIn) return;
    setActionLoading(`check-in-${pendingCheckIn._id}`);
    try {
      await apiRequest(`/staff/bookings/${pendingCheckIn._id}/check-in`, { method: 'POST' });
      setPendingCheckIn(null);
      await loadOverview();
    } catch (error) {
      setPendingCheckIn(null);
      throw error;
    } finally {
      setActionLoading(null);
    }
  };

  const confirmCheckOut = async () => {
    if (!pendingCheckOut) return;
    setActionLoading(`check-out-${pendingCheckOut._id}`);
    try {
      await apiRequest(`/staff/bookings/${pendingCheckOut._id}/check-out`, { method: 'POST' });
      setPendingCheckOut(null);
      await loadOverview();
    } catch (error) {
      setPendingCheckOut(null);
      throw error;
    } finally {
      setActionLoading(null);
    }
  };

  const cancelAction = () => {
    setPendingCheckIn(null);
    setPendingCheckOut(null);
  };

  const updateRoom = async (roomId: string, changes: RoomChange) => {
    await apiRequest(`/staff/rooms/${roomId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
    await loadOverview();
  };

  const updateRequest = async (id: string, action: 'fulfill-request' | 'early-check-in' | 'late-checkout', body: Record<string, string>) => {
    setActionLoading(id);
    setRequestError('');
    try {
      await apiRequest(`/staff/bookings/${id}/${action}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      await loadOverview();
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'Unable to update this request.');
    } finally {
      setActionLoading(null);
    }
  };

  const reportMaintenance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reportRoom || actionLoading) return;
    const fields = new FormData(event.currentTarget);
    setActionLoading('maintenance');
    setReportError('');
    try {
      await apiRequest('/staff/tickets', {
        method: 'POST',
        body: JSON.stringify({
          roomId: reportRoom._id, description: fields.get('description'), priority: fields.get('priority'),
        }),
      });
      reportDialog.current?.close();
      updateFilters({ ticketAssignee: '', ticketPriority: '', ticketStatus: '' });
      setTab('tickets');
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not report the issue.');
    } finally {
      setActionLoading(null);
    }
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

  const handleTicketAssign = async (
    ticketId: string,
    assignedTo: string | null
  ) => {
    await apiRequest(`/staff/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedTo }),
    });
    await loadOverview();
  };

  const handleTicketPriority = async (
    ticketId: string,
    priority: ServiceRequestItem['priority']
  ) => {
    await apiRequest(`/staff/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ priority }),
    });
    await loadOverview();
  };

  const bookings = data?.bookings || [];
  const overdue = overdueCheckouts(data?.checkoutDeadlines ?? [], now);
  const [showNotifications, setShowNotifications] = useState(false);
  const [reading, setReading] = useState('');
  const [readError, setReadError] = useState(false);
  const notices = data?.activeResortId === selectedResortId
    ? data.notifications.filter(n => !n.due || Date.parse(n.due) < now.getTime()) : [];
  const unread = notices.filter(n => !n.read).length;
  async function markRead(key: string) {
    setReading(key);
    setReadError(false);
    try {
      await apiRequest(`/staff/notifications/read?resortId=${selectedResortId}`, {
        method: 'PATCH', body: JSON.stringify({ key }),
      });
      setData(current => current?.activeResortId === selectedResortId ? {
        ...current, notifications: current.notifications.map(n => n.key === key ? { ...n, read: true } : n),
      } : current);
    } catch {
      setReadError(true);
    } finally {
      setReading('');
    }
  }
  const timeRequests = tab === 'late' ? data?.lateCheckouts : data?.earlyCheckIns;
  const detailGuest = typeof details?.guestId === 'object' ? details.guestId : null;
  const canViewContact = user?.role === 'admin' ||
    ((user?.role === 'staff' || user?.role === 'manager') &&
      user.assignedResortId && user.assignedResortId === data?.activeResortId);
  const phone = canViewContact && detailGuest?.phone?.trim();
  const email = canViewContact && detailGuest?.email?.trim();
  const rooms = data?.rooms || [];
  const tickets = data?.tickets || [];

  const operations = data?.operations;
  const inHouseCount = bookings.filter((b) => b.status === 'checked_in').length;
  const occupancy = data?.occupancy;

  return (
    <DashboardShell
      badge="Dashboard 2 • Front-Desk & Operations"
      title={greeting.title}
      subtitle={greeting.subtitle}
      actions={
        data?.resorts && (
          <>
          <button className="flex items-center gap-2 rounded-full border bg-white px-3 py-2 text-sm text-[#0F2926]"
            aria-label={`Notifications, ${unread} unread`} aria-expanded={showNotifications}
            onClick={() => {
              if (!showNotifications) void loadOverview();
              setShowNotifications(!showNotifications);
            }}>
            <Bell size={18} />
            <span className="rounded-full bg-[#0F2926] px-2 text-xs text-white">{unread}</span>
          </button>
          <select
            value={selectedResortId}
            onChange={(e) => {
              setReadError(false);
              setSelectedResortId(e.target.value);
              updateFilters(emptyRoomFilters, e.target.value);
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
          </>
        )
      }
    >
      {showNotifications && (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 text-[#0F2926]">
          <h2 className="mb-2 text-lg font-semibold">Notifications · {unread} unread</h2>
          {readError && <p role="alert">Unable to mark as read. Refresh and try again.</p>}
          {!notices.length && <p className="text-sm">{!selectedResortId ? 'Select a resort to view notifications.'
            : loading ? 'Loading notifications…' : 'No current notifications.'}</p>}
          <ul className="max-h-72 divide-y overflow-y-auto">
            {notices.map(n => (
              <li key={n.key} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className={n.read ? 'text-stone-500' : 'font-semibold'}>{n.message}</span>
                {n.read ? <span className="text-xs text-stone-500">Read</span> :
                  <button disabled={!!reading} onClick={() => markRead(n.key)}
                    className="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold hover:bg-stone-100">
                    Mark as read
                  </button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {overdue.length > 0 && (
        <section aria-label="Overdue checkouts" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-rose-900">
          <h2 className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-5 w-5" /> Overdue checkouts ({overdue.length})
          </h2>
          <ul className="mt-2 divide-y divide-rose-200">
            {overdue.map(stay => (
              <li key={stay._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                <strong>{stay.guestName || 'Guest'}</strong>
                <span>Room {stay.roomNumber || 'unassigned'}</span>
                <span>Due {formatDateShort(stay.due)} at {stay.due.slice(11, 16)} UTC</span>
                <strong className="sm:ml-auto">{stay.duration} overdue</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {overdueTickets.length > 0 && (
        <section aria-label="Overdue service tickets" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-rose-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-5 w-5" /> Overdue service tickets ({overdueTickets.length})
            </h2>
            <button className="cursor-pointer text-sm font-semibold underline" onClick={() => {
              setTab('tickets');
              updateFilters({ ticketStatus: 'overdue', ticketPriority: '', ticketAssignee: '' });
              requestAnimationFrame(() => ticketFilters.current?.scrollIntoView({ block: 'center' }));
            }}>View overdue tickets</button>
          </div>
          <ul className="mt-2 max-h-48 divide-y divide-rose-200 overflow-y-auto">
            {overdueTickets.map(ticket => (
              <li key={ticket._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                <span className="font-mono text-xs">#{ticket._id}</span>
                <StatusBadge status={ticket.priority} />
                <span>{ticket.assignee || 'Unassigned'}</span>
                <strong className="sm:ml-auto">{ticket.duration} overdue</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[#0F2926]">Today’s operations (UTC)</h2>
        <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={event => {
          event.preventDefault();
          void downloadOperations();
        }}>
          <label>Export date (UTC)
            <input className="ml-2 rounded-lg border p-2" type="date" required max={operationsDay}
              value={exportDate ?? operationsDay} onChange={event => setExportDate(event.target.value)} />
          </label>
          <button className="rounded-lg bg-[#0F2926] px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={exporting || !selectedResortId}>{exporting ? 'Downloading…' : 'Download CSV'}</button>
          {exportError && <span role="alert" className="text-red-700">{exportError}</span>}
        </form>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Expected Arrivals"
          value={operations?.expectedArrivals ?? '—'}
          subtitle="Awaiting check-in today"
          icon={<DoorOpen className="h-5 w-5" />}
        />
        <KpiCard
          label="Expected Departures"
          value={operations?.expectedDepartures ?? '—'}
          subtitle="Due to check out today"
          icon={<ArrowRight className="h-5 w-5" />}
          accent="gold"
        />
        <KpiCard
          label="Completed Check-ins"
          value={operations?.checkIns ?? '—'}
          icon={<LogIn className="h-5 w-5" />}
        />
        <KpiCard
          label="Completed Checkouts"
          value={operations?.checkouts ?? '—'}
          icon={<LogOut className="h-5 w-5" />}
          accent="slate"
        />
        <KpiCard
          label="Pending Service Tickets"
          value={operations?.pendingTickets ?? '—'}
          subtitle="Open or in progress"
          icon={<ClipboardList className="h-5 w-5" />}
          accent="rose"
        />
        <KpiCard
          label="In-House Guests"
          value={inHouseCount}
          subtitle="Currently checked in"
          icon={<Sparkles className="h-5 w-5" />}
          accent="gold"
        />
        <section className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs sm:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
              <BedDouble className="h-5 w-5" /> Room occupancy
            </h3>
            <span className="text-2xl font-bold text-[#0F2926]">{occupancy ? `${occupancy.percentage}%` : '—'}</span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-y-3 text-center sm:grid-cols-6">
            {(['total', 'occupied', 'available', 'dirty', 'cleaning', 'maintenance'] as const).map(status => (
              <div key={status}>
                <dt className="text-xs capitalize text-stone-500">{status}</dt>
                <dd className="font-bold text-[#0F2926]">{occupancy?.[status] ?? '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {data && ([
        { title: 'Upcoming arrivals', rows: data.upcomingArrivals, field: 'checkIn', column: 'Arrival date', empty: 'confirmed arrivals' },
        { title: 'Upcoming departures', rows: data.upcomingDepartures, field: 'checkOut', column: 'Checkout date', empty: 'scheduled departures' },
      ] as const).map(({ title, rows, field, column, empty }) => (
        <section key={field} className="mt-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-[#0F2926]">
            <Calendar className="h-5 w-5" /> {title}
            <span className="text-sm font-normal text-stone-600">Next 7 days, including today (UTC)</span>
          </h2>
          <div className="max-h-80 overflow-auto rounded-3xl border border-stone-200 bg-white shadow-sm">
            {rows.length === 0 ? (
              <p className="px-5 py-4 text-sm text-stone-600">No {empty} in the next 7 days.</p>
            ) : (
              <table aria-label={title} className="w-full whitespace-nowrap text-left text-sm">
                <thead className="sticky top-0 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    {[column, 'Guest', 'Booking code', 'Room', 'Status', 'Details'].map(label => (
                      <th key={label} className="px-5 py-3.5">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map(booking => (
                    <tr key={booking._id} className="hover:bg-stone-50/70">
                      <td className="px-5 py-4">{formatDateShort(booking[field])}</td>
                      <td className="px-5 py-4 font-semibold text-[#0F2926]">{typeof booking.guestId === 'object' && booking.guestId?.fullName || 'Guest'}</td>
                      <td className="px-5 py-4 font-mono text-xs font-bold text-[#9E7840]">{booking.bookingCode}</td>
                      <td className="px-5 py-4">{booking.roomId?.roomNumber || 'Unassigned'}</td>
                      <td className="px-5 py-4"><StatusBadge status={booking.status} /></td>
                      <td className="px-5 py-4">{viewDetails(booking)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ))}

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2">
        {[
          { id: 'desk', label: `Front Desk Queue (${bookings.length})` },
          { id: 'rooms', label: `Housekeeping Matrix (${rooms.length})` },
          { id: 'tickets', label: `Service Tickets (${tickets.length})` },
          { id: 'requests', label: `Guest Special Requests (${data?.specialRequests.length ?? 0})` },
          { id: 'early', label: `Early Check-in (${data?.earlyCheckIns.length ?? 0})` },
          { id: 'late', label: `Late Checkout (${data?.lateCheckouts.length ?? 0})` },
          { id: 'handover', label: 'Shift Handover' },
          { id: 'activity', label: 'Activity Log' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => { setRequestError(''); setTab(item.id as typeof tab); }}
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

      {/* Filters - only show on desk tab */}
      {tab === 'desk' && (
        <div className="mt-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search booking code or guest name..."
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent"
            />
          </div>

          {/* Status Filter */}
          <div className="relative w-full sm:w-40">
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked In</option>
              <option value="checked_out">Checked Out</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          {/* View Filter (Arrivals, In-House, Departures) */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'arrivals', label: 'Arrivals', icon: <ArrowRight className="h-3.5 w-3.5" /> },
              { value: 'in-house', label: 'In-House', icon: <User className="h-3.5 w-3.5" /> },
              { value: 'departures', label: 'Departures', icon: <ArrowLeft className="h-3.5 w-3.5" /> },
            ].map((item) => (
              <button
                key={item.value}
                onClick={() => handleFilterChange('view', filters.view === item.value ? '' : item.value)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  filters.view === item.value
                    ? 'bg-[#0F2926] text-white'
                    : 'bg-white text-stone-700 border border-stone-300 hover:bg-stone-100'
                }`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            ))}
          </div>

          {/* Clear Filters */}
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      )}

      {/* Ticket Filters - only show on tickets tab */}
      {tab === 'tickets' && data && (
        <div ref={ticketFilters} className="mt-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          {/* Assignee Filter */}
          <div className="relative w-full sm:w-48">
            <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <select
              value={filters.ticketAssignee}
              onChange={(e) => handleFilterChange('ticketAssignee', e.target.value)}
              className="w-full appearance-none pl-9 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Assignees</option>
              {data.staffUsers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.fullName}
                </option>
              ))}
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          {/* Priority Filter */}
          <div className="relative w-full sm:w-40">
            <Flag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <select
              value={filters.ticketPriority}
              onChange={(e) => handleFilterChange('ticketPriority', e.target.value)}
              className="w-full appearance-none pl-9 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Priorities</option>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          {/* Status Filter */}
          <div className="relative w-full sm:w-40">
            <select
              aria-label="Ticket status"
              value={filters.ticketStatus}
              onChange={(e) => handleFilterChange('ticketStatus', e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="overdue">Overdue ({overdueTickets.length})</option>
              <option value="resolved">Resolved</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          {/* Clear Filters */}
          {hasActiveTicketFilters && (
            <button
              onClick={() => updateFilters({ ticketAssignee: '', ticketPriority: '', ticketStatus: '' })}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      )}

      {/* Room Filters - only show on rooms tab */}
      {tab === 'rooms' && data && (
        <div className="mt-4 flex flex-wrap gap-3 items-center">
          <select aria-label="Room type" value={filters.roomType}
            onChange={e => handleFilterChange('roomType', e.target.value)}
            className="max-w-full cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-[#0F2926]">
            <option value="">All room types</option>
            {data.roomOptions.types.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
          <select aria-label="Guest capacity" value={filters.roomGuests}
            onChange={e => handleFilterChange('roomGuests', e.target.value)}
            className="cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-[#0F2926]">
            <option value="">Any capacity</option>
            {Array.from({ length: data.roomOptions.maxGuests }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1} guest{i ? 's' : ''}</option>
            ))}
          </select>
          {/* Room Status Filter */}
          <div className="relative w-full sm:w-48">
            <Layers className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <select
              aria-label="Room availability"
              value={filters.roomStatus}
              onChange={(e) => handleFilterChange('roomStatus', e.target.value)}
              className="w-full appearance-none pl-9 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="available">Ready to assign</option>
              <option value="occupied">Occupied</option>
              <option value="dirty">Dirty</option>
              <option value="cleaning">Cleaning</option>
              <option value="maintenance">Maintenance</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          {/* Floor Filter */}
          <div className="relative w-full sm:w-40">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <select
              aria-label="Room floor"
              value={filters.roomFloor}
              onChange={(e) => handleFilterChange('roomFloor', e.target.value)}
              className="w-full appearance-none pl-9 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
            >
              <option value="">All Floors</option>
              {data.roomOptions.floors
                .map((floor) => (
                  <option key={floor} value={String(floor)}>
                    Floor {floor}
                  </option>
                ))}
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-stone-400">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </span>
          </div>

          <span role="status" className="text-sm font-semibold text-[#0F2926]">
            {loading ? 'Updating…' : `${rooms.length} of ${data.occupancy.total} rooms`}
          </span>
          {hasActiveRoomFilters && (
            <button
              onClick={clearRoomFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      )}

      {loading && !data ? (
        <div className="mt-6 h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      ) : tab === 'desk' ? (
        <div className="mt-6 overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
          {bookings.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-stone-100">
                <Filter className="h-6 w-6 text-stone-400" />
              </div>
              <h3 className="text-lg font-semibold text-[#0F2926]">No bookings found</h3>
              <p className="mt-1 text-sm text-stone-500">
                {hasActiveFilters
                  ? 'Try adjusting your filters or click Clear to see all bookings.'
                  : 'There are no bookings matching the current resort scope.'}
              </p>
              {hasActiveFilters && (
                <button
                  onClick={clearFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173D38] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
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
                        {canViewContact && guest?.email && <p className="text-xs text-stone-500">{guest.email}</p>}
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
                      <td className="space-x-2 whitespace-nowrap px-5 py-4 text-right">
                        {viewDetails(b)}
                        {b.status === 'confirmed' && (
                          <button
                            onClick={() => handleCheckIn(b)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            Check In
                          </button>
                        )}
                        {b.status === 'checked_in' && (
                          <button
                            onClick={() => handleCheckOut(b)}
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
          )}
        </div>
      ) : tab === 'activity' ? (
        selectedResortId ? <StaffActivityLog key={selectedResortId} resortId={selectedResortId} />
          : <p className="mt-6 text-sm text-stone-600">Select a resort to view activity.</p>
      ) : tab === 'handover' ? (
        selectedResortId ? <ShiftHandover key={selectedResortId} resortId={selectedResortId} />
          : <p className="mt-6 text-sm text-stone-600">Select a resort to view and add handover notes.</p>
      ) : tab === 'early' || tab === 'late' ? (
        <section aria-label={tab === 'late' ? 'Late checkout requests' : 'Early check-in requests'} className="mt-6 space-y-3">
          {requestError && <p role="alert" className="text-sm text-rose-700">{requestError}</p>}
          {!timeRequests?.length ? (
            <p className="text-sm text-stone-600">{tab === 'late' ? 'No late checkout requests for active stays.' : 'No early check-in requests for confirmed bookings.'}</p>
          ) : <p className="text-sm text-stone-600">Times are local to the resort. {tab === 'late'
            ? 'Approval updates the scheduled checkout time. The guest stays checked in.'
            : 'Approval leaves the guest booked until front desk check-in.'}</p>}
          {timeRequests?.map(item => {
            const late = 'lateCheckoutStatus' in item;
            const action = late ? 'late-checkout' : 'early-check-in';
            const status = late ? item.lateCheckoutStatus : item.earlyCheckInStatus;
            const date = late ? item.checkOut : item.checkIn;
            const ready = late || (item.roomId?.isActive && item.roomId.housekeepingStatus === 'available');
            const eligible = ready && date.slice(0, 10) >= operationsDay;
            return (
              <article key={item._id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <div className="flex-1 basis-60">
                  <h3 className="font-semibold text-[#0F2926]">{item.guestId?.fullName || 'Guest'}
                    <span className="ml-3 font-mono text-xs text-[#9E7840]">{item.bookingCode}</span>
                  </h3>
                  <p className="mt-1 text-sm text-stone-600">Requested {late ? 'checkout' : 'arrival'} · {formatDateShort(date)} at <strong>{late ? item.requestedCheckoutTime : item.requestedArrivalTime}</strong></p>
                </div>
                <span className="text-sm text-stone-600">Room {item.roomId?.roomNumber || 'unassigned'}{!late && (ready ? ' · Ready' : ' · Not ready')}</span>
                <StatusBadge status={status} />
                {status === 'pending' && (
                  <div className="flex gap-2">
                    <button disabled={!eligible || !!actionLoading || loading}
                      onClick={() => updateRequest(item._id, action, { decision: 'approved' })}
                      className="cursor-pointer rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">Approve</button>
                    <button disabled={!!actionLoading || loading}
                      onClick={() => updateRequest(item._id, action, { decision: 'rejected' })}
                      className="cursor-pointer rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 disabled:opacity-40">Reject</button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ) : tab === 'requests' ? (
        <section aria-label="Guest special requests" className="mt-6 space-y-3">
          {requestError && <p role="alert" className="text-sm text-rose-700">{requestError}</p>}
          {!data?.specialRequests.length && (
            <p className="text-sm text-stone-600">No special requests for active bookings.</p>
          )}
          {data?.specialRequests.map(request => (
            <article key={request._id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="font-semibold text-[#0F2926]">
                  {request.guestId?.fullName || 'Guest'}
                  <span className="ml-3 font-mono text-xs text-[#9E7840]">{request.bookingCode}</span>
                </h3>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-600">{request.specialRequests}</p>
              </div>
              <StatusBadge status={request.specialRequestsFulfilled ? 'fulfilled' : 'pending'} />
              {!request.specialRequestsFulfilled && (
                <button
                  disabled={!!actionLoading || loading}
                  onClick={() => updateRequest(request._id, 'fulfill-request', { specialRequests: request.specialRequests })}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {actionLoading === request._id ? 'Saving…' : 'Mark as fulfilled'}
                </button>
              )}
            </article>
          ))}
        </section>
      ) : tab === 'rooms' ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!loading && !rooms.length && <p className="col-span-full text-sm text-stone-600">No rooms match these filters.</p>}
          {rooms.map((room) => (
            <RoomCard
              key={room._id}
              room={room}
              staffUsers={data?.staffUsers ?? []}
              cleaningItems={data?.cleaningItems ?? []}
              onUpdate={updateRoom}
              onReport={room => {
                setReportRoom(room);
                setReportError('');
                reportDialog.current?.showModal();
              }}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {!loading && !tickets.length && <p className="text-sm text-stone-600">No tickets match these filters.</p>}
          {tickets.map((t) => (
            <div
              key={t._id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${ticketDelays.has(t._id) ? 'border-rose-400 ring-1 ring-rose-200' : 'border-stone-200'}`}
            >
              <div>
                {ticketDelays.has(t._id) && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-1 text-xs text-rose-800">
                    <span className="font-mono">#{t._id}</span>
                    <strong>{ticketDelays.get(t._id)} overdue</strong>
                  </div>
                )}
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
                {t.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-600">{t.notes}</p>}
                <p className="mt-2 text-xs text-stone-500">
                  {t.bookingId ? `Guest: ${t.guestId?.fullName || 'Guest'} • Room ${t.roomId?.roomNumber || 'N/A'} (${t.bookingId.bookingCode})`
                    : `Staff report • ${t.resortId?.name || 'Resort'}`}
                </p>
                {t.assignedTo && (
                  <p className="mt-1 text-xs text-stone-500 flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    Assigned: {t.assignedTo.fullName}
                  </p>
                )}
                <details className="mt-4 rounded-xl bg-[#FAF8F5] px-4 py-3">
                  <summary className="cursor-pointer text-sm font-semibold text-[#0F2926]">
                    Activity timeline ({t.activity?.length ?? 0})
                  </summary>
                  {!t.activity?.length && <p className="mt-2 text-xs text-stone-600">No recorded activity.</p>}
                  <ol className="ml-1 mt-3 max-h-72 overflow-y-auto pl-2">
                    {t.activity?.map((event, index) => (
                      <li key={`${event.createdAt}-${index}`} className="relative border-l border-stone-300 pb-4 pl-4 last:pb-0">
                        <span className="absolute -left-1 top-1.5 h-2 w-2 rounded-full bg-[#9E7840]" />
                        <p className="break-words text-sm font-medium text-[#0F2926] first-letter:uppercase">
                          {event.description.replaceAll(' -> ', ' → ').replaceAll('in_progress', 'in progress')}
                        </p>
                        <p className="mt-1 text-xs text-stone-600">
                          {event.actor || 'Actor not recorded'} · <time dateTime={event.createdAt}>
                            {formatDateShort(event.createdAt)} {event.createdAt.slice(11, 19)} UTC
                          </time>
                        </p>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-stone-100 pt-3">
                {/* Assignee dropdown */}
                {data && (
                  <select
                    value={t.assignedTo?._id || ''}
                    onChange={(e) => handleTicketAssign(t._id, e.target.value || null)}
                    className="w-full appearance-none pl-3 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
                  >
                    <option value="">Unassigned</option>
                    {data.staffUsers.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                )}

                {/* Priority dropdown */}
                <select
                  value={t.priority}
                  onChange={(e) => handleTicketPriority(t._id, e.target.value as ServiceRequestItem['priority'])}
                  className="w-full appearance-none pl-3 pr-8 py-2 text-sm border border-stone-300 rounded-full bg-white text-[#0F2926] focus:outline-none focus:ring-2 focus:ring-[#9E7840] focus:border-transparent cursor-pointer"
                >
                  {ticketPriorities.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
                </select>

                {/* Status actions */}
                <div className="flex items-center gap-2">
                  {t.status !== 'in_progress' && t.status !== 'resolved' && (
                    <button
                      onClick={() => handleTicketStatus(t._id, 'in_progress')}
                      className="flex-1 rounded-full bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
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
            </div>
          ))}
        </div>
      )}

      <dialog ref={reportDialog} aria-labelledby="maintenance-title" onClose={e => {
        e.currentTarget.querySelector('form')?.reset();
        setReportRoom(null);
      }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 shadow-xl backdrop:bg-black/40">
        <form onSubmit={reportMaintenance} className="space-y-4 text-sm text-[#0F2926]">
          <h3 id="maintenance-title" className="text-lg font-semibold">Report maintenance · Room {reportRoom?.roomNumber}</h3>
          <label className="block font-semibold">Issue description
            <textarea name="description" required minLength={3} maxLength={500} rows={4}
              className="mt-2 block w-full rounded-xl border border-stone-300 p-3 font-normal" />
          </label>
          <label className="block font-semibold">Priority
            <select name="priority" defaultValue="normal" className="mt-2 block w-full rounded-full border border-stone-300 px-3 py-2 font-normal">
              {ticketPriorities.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
            </select>
          </label>
          <p className="text-xs text-stone-600">Creates a service ticket and keeps the current room status.</p>
          {reportError && <p role="alert" className="text-rose-700">{reportError}</p>}
          <div className="flex justify-end gap-4">
            <button type="button" onClick={() => reportDialog.current?.close()} className="cursor-pointer">Cancel</button>
            <button disabled={!!actionLoading} className="cursor-pointer rounded-full bg-[#0F2926] px-4 py-2 font-semibold text-white disabled:opacity-50">Submit report</button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={detailsDialog}
        aria-labelledby="booking-details-heading"
        onClose={() => setDetails(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 shadow-xl backdrop:bg-black/40"
      >
        <div className="flex items-center justify-between">
          <h3 id="booking-details-heading" className="text-lg font-semibold text-[#0F2926]">Booking Details</h3>
          <button aria-label="Close booking details" onClick={() => detailsDialog.current?.close()} className="cursor-pointer text-stone-500 hover:text-stone-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        {details && (
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm text-stone-500 [&>dd]:text-right [&>dd]:font-semibold [&>dd]:text-[#0F2926]">
            <dt>Guest</dt><dd>{detailGuest?.fullName || 'Guest'}</dd>
            {phone && /\d/.test(phone) && (
              <>
                <dt>Phone</dt>
                <dd>
                  <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-2 text-emerald-800 hover:underline">
                    <Phone className="h-4 w-4 shrink-0" /> Call {phone}
                  </a>
                </dd>
              </>
            )}
            {email && (
              <>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${encodeURIComponent(email).replace('%40', '@')}`} className="inline-flex max-w-full items-center gap-2 text-emerald-800 hover:underline">
                    <Mail className="h-4 w-4 shrink-0" /><span className="break-all">{email}</span>
                  </a>
                </dd>
              </>
            )}
            <dt>Booking code</dt><dd className="font-mono">{details.bookingCode}</dd>
            <dt>Room</dt><dd>{details.roomId?.roomNumber || 'Unassigned'}</dd>
            <dt>Room type</dt><dd>{details.roomTypeId?.name || 'Unavailable'}</dd>
            <dt>Guest count</dt><dd>{details.guestsCount ?? '—'}</dd>
            <dt>Arrival date</dt><dd>{formatDateShort(details.checkIn)}</dd>
            <dt>Departure date</dt><dd>{formatDateShort(details.checkOut)}{details.lateCheckoutStatus === 'approved' && ` · ${details.requestedCheckoutTime}`}</dd>
            <dt>Status</dt><dd><StatusBadge status={details.status} /></dd>
          </dl>
        )}
      </dialog>

      {/* Check-in Confirmation Dialog */}
      {pendingCheckIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#0F2926]">Confirm Check-In</h3>
              <button onClick={cancelAction} className="text-stone-400 hover:text-stone-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-500">Booking Code</span>
                <span className="font-mono font-bold text-[#9E7840]">{pendingCheckIn.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Guest</span>
                <span className="font-semibold text-[#0F2926] text-right max-w-[60%] text-ellipsis overflow-hidden">
                  {pendingCheckIn.guestId && typeof pendingCheckIn.guestId === 'object' ? pendingCheckIn.guestId.fullName : 'Guest'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Room</span>
                <span className="font-medium text-stone-800 text-right">
                  {pendingCheckIn.roomId && typeof pendingCheckIn.roomId === 'object' ? `Unit ${pendingCheckIn.roomId.roomNumber}` : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Room Type</span>
                <span className="text-stone-600 text-right">
                  {pendingCheckIn.roomTypeId && typeof pendingCheckIn.roomTypeId === 'object' ? pendingCheckIn.roomTypeId.name : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Stay</span>
                <span className="text-stone-600 text-right">
                  {formatDateShort(pendingCheckIn.checkIn)} → {formatDateShort(pendingCheckIn.checkOut)} ({pendingCheckIn.nights}n)
                </span>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={cancelAction}
                className="flex-1 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                onClick={confirmCheckIn}
                disabled={actionLoading === `check-in-${pendingCheckIn._id}`}
                className="flex-1 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {actionLoading === `check-in-${pendingCheckIn._id}` ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking in...
                  </span>
                ) : (
                  'Confirm Check-In'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Check-out Confirmation Dialog */}
      {pendingCheckOut && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#0F2926]">Confirm Check-Out</h3>
              <button onClick={cancelAction} className="text-stone-400 hover:text-stone-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-stone-500">Booking Code</span>
                <span className="font-mono font-bold text-[#9E7840]">{pendingCheckOut.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Guest</span>
                <span className="font-semibold text-[#0F2926] text-right max-w-[60%] text-ellipsis overflow-hidden">
                  {pendingCheckOut.guestId && typeof pendingCheckOut.guestId === 'object' ? pendingCheckOut.guestId.fullName : 'Guest'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Room</span>
                <span className="font-medium text-stone-800 text-right">
                  {pendingCheckOut.roomId && typeof pendingCheckOut.roomId === 'object' ? `Unit ${pendingCheckOut.roomId.roomNumber}` : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Room Type</span>
                <span className="text-stone-600 text-right">
                  {pendingCheckOut.roomTypeId && typeof pendingCheckOut.roomTypeId === 'object' ? pendingCheckOut.roomTypeId.name : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Stay</span>
                <span className="text-stone-600 text-right">
                  {formatDateShort(pendingCheckOut.checkIn)} → {formatDateShort(pendingCheckOut.checkOut)} ({pendingCheckOut.nights}n)
                </span>
              </div>
              <div className="pt-2 border-t border-stone-100 flex items-center gap-2 text-amber-700">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span className="text-xs">Room will be marked as <strong>dirty</strong> for housekeeping.</span>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={cancelAction}
                className="flex-1 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                onClick={confirmCheckOut}
                disabled={actionLoading === `check-out-${pendingCheckOut._id}`}
                className="flex-1 rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {actionLoading === `check-out-${pendingCheckOut._id}` ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking out...
                  </span>
                ) : (
                  'Confirm Check-Out'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
