import { Router, type Request } from 'express';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { Room, HousekeepingStatus, CLEANING_ITEMS } from '../models/Room.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { AuditLog } from '../models/AuditLog.js';
import { NotificationRead } from '../models/NotificationRead.js';
import { HandoverNote, handoverCategories } from '../models/HandoverNote.js';
import { Resort } from '../models/Resort.js';
import { User } from '../models/User.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getScopedResortId, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../services/audit.js';
import { env } from '../config/env.js';

const router = Router();
const guestContactFields = 'fullName email phone';
router.use(requireAuth, requireRole('staff', 'manager', 'admin'));

// Valid room status transitions
const VALID_ROOM_TRANSITIONS: Record<HousekeepingStatus, HousekeepingStatus[]> = {
  available: ['occupied', 'dirty', 'maintenance'],
  occupied: ['dirty'], // Occupied rooms must be checked out first (becomes dirty)
  dirty: ['cleaning', 'maintenance'],
  cleaning: ['available', 'maintenance'],
  maintenance: ['available', 'dirty'],
};

const updateRoomStatusSchema = z.object({
  housekeepingStatus: z.enum(['available', 'occupied', 'dirty', 'cleaning', 'maintenance']).optional(),
  notes: z.string().max(300).optional(),
}).strict().refine((data) => data.housekeepingStatus !== undefined || data.notes !== undefined, {
  message: 'Either housekeepingStatus or notes must be provided',
}).or(z.object({ assignedTo: z.string().regex(/^[a-f0-9]{24}$/i) }).strict())
  .or(z.object({ cleaningItem: z.enum(CLEANING_ITEMS), checked: z.boolean() }).strict());

const ticketPriority = z.enum(['low', 'normal', 'high', 'urgent']);
const updateTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved']).optional(),
  assignedTo: z.string().optional().nullable(),
  priority: ticketPriority.optional(),
});

function staffResortId(req: Request) {
  const requested = req.query.resortId;
  if (requested && (typeof requested !== 'string' || !/^[a-f0-9]{24}$/i.test(requested))) {
    throw new AppError(400, 'Invalid resort.');
  }
  const { role, assignedResortId } = req.user!;
  if (role !== 'admin' && (!assignedResortId || (requested && requested !== assignedResortId))) {
    throw new AppError(403, 'Access is limited to your assigned resort.');
  }
  return getScopedResortId(req, requested as string | undefined);
}

router.patch('/notifications/read', asyncHandler(async (req, res) => {
  const resortId = staffResortId(req);
  if (!resortId) throw new AppError(400, 'Select a resort.');
  const { key } = z.object({
    key: z.string().regex(/^(arrival|checkout|urgent|cleaning):[a-f0-9]{24}:\d{1,13}$/),
  }).strict().parse(req.body);
  const [kind, _id, version] = key.split(':');
  const scope = { _id, resortId };
  const stamp = new Date(Number(version));
  const current = kind === 'urgent'
    ? await ServiceRequest.exists({ ...scope, updatedAt: stamp, priority: 'urgent', status: { $in: ['open', 'in_progress'] } })
    : kind === 'cleaning'
      ? await Room.exists({ ...scope, updatedAt: stamp, isActive: true, housekeepingStatus: { $in: ['dirty', 'cleaning'] } })
      : await Booking.exists({ ...scope, ...(kind === 'arrival'
        ? { status: 'confirmed', checkIn: stamp }
        : { status: 'checked_in', checkedOutAt: null, checkOut: stamp }) });
  if (!current) throw new AppError(404, 'Notification no longer available.');
  const receipt = { resortId, userId: req.user!.userId, key };
  await NotificationRead.updateOne(receipt, { $setOnInsert: receipt }, { upsert: true });
  res.json({ key });
}));

router.get('/daily-operations.csv', asyncHandler(async (req, res) => {
  const resortId = staffResortId(req);
  if (!resortId) throw new AppError(400, 'Select a resort.');
  const date = z.string().date().parse(req.query.date);
  const today = new Date().toISOString().slice(0, 10);
  if (date > today) throw new AppError(400, 'Select today or an earlier date.');
  const start = new Date(date);
  const end = new Date(start.getTime() + 86400000);
  const day = { $gte: start, $lt: end };
  const stays = { resortId, status: { $ne: 'cancelled' } };
  const rooms = { resortId, isActive: true };
  const tickets = { resortId, createdAt: day };

  // Only current room status is stored. Reconstruct past nights from actual stays.
  const occupiedFilter = date === today
    ? { housekeepingStatus: 'occupied' }
    : { _id: { $in: await Booking.distinct('roomId', {
        ...stays, checkedInAt: { $lt: end },
        $or: [{ checkedOutAt: { $gte: end } }, { status: 'checked_in', checkedOutAt: null }],
      }) } };
  const [arrivals, departures, checkIns, checkouts, total, occupied, open, pending, resolved] = await Promise.all([
    Booking.countDocuments({ ...stays, checkIn: day }),
    Booking.countDocuments({ ...stays, checkOut: day }),
    Booking.countDocuments({ ...stays, checkedInAt: day }),
    Booking.countDocuments({ ...stays, checkedOutAt: day }),
    Room.countDocuments(rooms),
    Room.countDocuments({ ...rooms, ...occupiedFilter }),
    ServiceRequest.countDocuments({ ...tickets, status: 'open' }),
    ServiceRequest.countDocuments({ ...tickets, status: 'in_progress' }),
    ServiceRequest.countDocuments({ ...tickets, status: 'resolved' }),
  ]);

  // Restrict cells to fixed headings, a validated ISO date and numeric aggregates.
  const header = 'Date (UTC),Arrivals,Departures,Check-ins,Checkouts,Active rooms,Occupied rooms,Occupancy (%),Tickets created,Open,In progress,Resolved';
  const row = [date, arrivals, departures, checkIns, checkouts, total, occupied,
    total ? Math.round(100 * occupied / total) : 0, open + pending + resolved, open, pending, resolved];
  res.set('Cache-Control', 'no-store').attachment(`daily-operations-${date}.csv`)
    .type('text/csv').send(`${header}\r\n${row.join(',')}\r\n`);
}));

const ticketActions = ['SERVICE_REQUEST_CREATED', 'SERVICE_TICKET_UPDATED'];
const activityFilters = z.object({
  type: z.enum(['check-in', 'checkout', 'housekeeping', 'ticket']).optional(),
  date: z.string().date().optional(),
  page: z.coerce.number().int().positive().max(100000).default(1),
});

router.get('/activity', asyncHandler(async (req, res) => {
  const resortId = staffResortId(req);
  if (!resortId) throw new AppError(400, 'Select a resort to view activity.');
  const { type, date, page } = activityFilters.parse(req.query);
  const start = date ? new Date(date) : null;
  const pageSize = 25;

  // Audit logs have no resort field. Scope by the recorded entity, not the actor's current assignment.
  const [bookings, rooms, tickets] = await Promise.all([
    !type || type === 'check-in' || type === 'checkout' ? Booking.distinct('_id', { resortId }) : [],
    !type || type === 'housekeeping' ? Room.distinct('_id', { resortId }) : [],
    !type || type === 'ticket' ? ServiceRequest.distinct('_id', { resortId }) : [],
  ]);
  const bookingActions = type === 'check-in' ? ['GUEST_CHECKED_IN'] : type === 'checkout'
    ? ['GUEST_CHECKED_OUT'] : ['GUEST_CHECKED_IN', 'GUEST_CHECKED_OUT'];
  const logs = await AuditLog.find({
    createdAt: start ? { $gte: start, $lt: new Date(start.getTime() + 86400000) } : { $type: 'date' },
    $or: [
      { entityType: 'Booking', entityId: { $in: bookings.map(String) }, action: { $in: bookingActions } },
      { entityType: 'Room', entityId: { $in: rooms.map(String) }, action: { $in: ['ROOM_STATUS_UPDATED', 'CLEANING_ASSIGNED', 'CLEANING_REASSIGNED'] } },
      { entityType: 'ServiceRequest', entityId: { $in: tickets.map(String) }, action: { $in: ticketActions } },
    ],
  }).select('action details createdAt actorId actorRole')
    .populate<{ actorId: { fullName: string } | null }>('actorId', 'fullName')
    .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize + 1).lean();

  res.json({
    hasMore: logs.length > pageSize,
    events: logs.slice(0, pageSize).map(log => ({
      _id: log._id, action: log.action, details: log.details, createdAt: log.createdAt,
      actor: log.actorRole === 'guest' ? 'Guest' : log.actorId?.fullName || null,
    })),
  });
}));

router.get('/handover-notes', asyncHandler(async (req, res) => {
  const resortId = staffResortId(req);
  if (!resortId) throw new AppError(400, 'Select a resort to view handover notes.');
  const notes = await HandoverNote.find({ resortId })
    .select('authorName category note createdAt')
    .sort({ createdAt: -1, _id: -1 }).lean();
  res.json({ notes });
}));

router.post(
  '/handover-notes',
  validateBody(z.object({
    category: z.enum(handoverCategories),
    note: z.string().trim().min(1).max(1000),
  }).strict()),
  asyncHandler(async (req, res) => {
    const resortId = staffResortId(req);
    if (!resortId || !await Resort.exists({ _id: resortId, status: { $ne: 'archived' } })) {
      throw new AppError(400, 'Select a current resort to add a handover note.');
    }
    const note = await HandoverNote.create({
      resortId, authorId: req.user!.userId, authorName: req.user!.fullName,
      category: req.body.category, note: req.body.note,
    });
    res.status(201).json({ note });
  })
);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const staffScope = req.user?.role !== 'admin';
    const resortId = staffResortId(req);

    const resortFilter = resortId ? { resortId } : {};

    // Parse filter query parameters
    const search = (req.query.search as string)?.trim() || '';
    const statusFilter = (req.query.status as string) || '';
    const viewFilter = (req.query.view as string) || ''; // 'arrivals', 'in-house', 'departures'

    // Ticket filters
    const ticketAssigneeFilter = (req.query.ticketAssignee as string) || '';
    const ticketPriorityFilter = (req.query.ticketPriority as string) || '';
    const ticketStatusFilter = (req.query.ticketStatus as string) || '';

    // Room filters
    const roomStatusFilter = (req.query.roomStatus as string) || '';
    const roomFloorFilter = (req.query.roomFloor as string) || '';
    const roomType = String(req.query.roomType || '');
    const roomGuests = String(req.query.roomGuests || '');
    if (roomGuests && (!Number.isSafeInteger(Number(roomGuests)) || Number(roomGuests) < 1)) {
      throw new AppError(400, 'Guest count must be a positive integer.');
    }

    // Build booking query (without search - we'll filter search in memory after populate)
    const bookingQuery: Record<string, unknown> = { ...resortFilter };

    // Status filter
    if (statusFilter && ['confirmed', 'checked_in', 'checked_out'].includes(statusFilter)) {
      bookingQuery.status = statusFilter;
    } else {
      bookingQuery.status = { $in: ['confirmed', 'checked_in', 'checked_out'] };
    }

    // View filter (arrivals, in-house, departures)
    const now = new Date();
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

    const today = { $gte: startOfToday, $lt: endOfToday };
    const arrivals = { ...resortFilter, checkIn: today, status: 'confirmed' };
    const departures = { ...resortFilter, checkOut: today, status: 'checked_in' };
    if (viewFilter === 'arrivals') {
      Object.assign(bookingQuery, arrivals);
    } else if (viewFilter === 'in-house') {
      bookingQuery.status = 'checked_in';
    } else if (viewFilter === 'departures') {
      Object.assign(bookingQuery, departures);
    }

    // Search filter regex (for in-memory filtering after populate)
    let searchFilter: Record<string, unknown> | null = null;
    if (search) {
      const searchRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      searchFilter = { bookingCode: searchRegex, fullName: searchRegex };
    }

    // Build ticket query
    const ticketQuery: Record<string, unknown> = { ...resortFilter };
    if (ticketAssigneeFilter) {
      ticketQuery.assignedTo = ticketAssigneeFilter;
    }
    if (ticketPriorityFilter && ['low', 'normal', 'high', 'urgent'].includes(ticketPriorityFilter)) {
      ticketQuery.priority = ticketPriorityFilter;
    }
    const overdueOnly = ticketStatusFilter === 'overdue';
    if (overdueOnly) {
      ticketQuery.status = { $in: ['open', 'in_progress'] };
      ticketQuery.$or = Object.entries(env.ticketHours).map(([priority, hours]) => ({
        priority, createdAt: { $lt: new Date(now.getTime() - hours * 3600000) },
      }));
    } else if (ticketStatusFilter && ['open', 'in_progress', 'resolved'].includes(ticketStatusFilter)) {
      ticketQuery.status = ticketStatusFilter;
    }

    const staffResortFilter = resortId ? { assignedResortId: resortId } : {};

    // Keep daily totals independent of list filters and result limits.
    const endOfWeek = new Date(startOfToday);
    endOfWeek.setUTCDate(endOfWeek.getUTCDate() + 7);
    const weeklyBookings = (field: 'checkIn' | 'checkOut', status: string) =>
      Booking.find({ ...resortFilter, status, ...(field === 'checkOut'
        ? { checkOut: { $lt: endOfWeek }, checkedOutAt: null }
        : { checkIn: { $gte: startOfToday, $lt: endOfWeek } }) })
        .select('bookingCode resortId guestId roomId roomTypeId guestsCount checkIn checkOut status lateCheckoutStatus requestedCheckoutTime')
        .populate<{ guestId: { fullName: string } | null }>('guestId', guestContactFields)
        .populate<{ roomId: { roomNumber: string } | null }>('roomId', 'roomNumber')
        .populate('roomTypeId', 'name')
        .sort({ [field]: 1, bookingCode: 1 })
        .lean();
    const [upcomingArrivals, activeDepartures, checkIns, checkouts, pending,
      earlyCheckIns, lateCheckouts, specialRequests, resorts, bookings, rooms, tickets, staffUsers] = await Promise.all([
      weeklyBookings('checkIn', arrivals.status),
      weeklyBookings('checkOut', departures.status),
      Booking.countDocuments({ ...resortFilter, checkedInAt: today }),
      Booking.countDocuments({ ...resortFilter, checkedOutAt: today }),
      ServiceRequest.find({ ...resortFilter, status: { $in: ['open', 'in_progress'] } })
        .select('priority createdAt updatedAt assignedTo title')
        .populate<{ assignedTo: { fullName: string } | null }>('assignedTo', 'fullName')
        .lean(),
      Booking.find({ ...resortFilter, status: 'confirmed', earlyCheckInStatus: { $exists: true } })
        .select('bookingCode guestId roomId checkIn requestedArrivalTime earlyCheckInStatus')
        .populate('guestId', 'fullName')
        .populate('roomId', 'roomNumber housekeepingStatus isActive')
        .sort({ checkIn: 1, requestedArrivalTime: 1 })
        .lean(),
      Booking.find({ ...resortFilter, status: 'checked_in', lateCheckoutStatus: { $exists: true } })
        .select('bookingCode guestId roomId checkOut requestedCheckoutTime lateCheckoutStatus')
        .populate('guestId', 'fullName')
        .populate('roomId', 'roomNumber')
        .sort({ checkOut: 1, requestedCheckoutTime: 1 })
        .lean(),
      Booking.find({ ...resortFilter, status: { $in: ['confirmed', 'checked_in'] }, specialRequests: /\S/ })
        .select('bookingCode guestId specialRequests specialRequestsFulfilled')
        .populate('guestId', 'fullName')
        .sort({ specialRequestsFulfilled: 1, checkIn: 1 })
        .lean(),
      Resort.find({ status: { $ne: 'archived' }, ...(staffScope ? { _id: resortId } : {}) }).select('name location checkOutTime').lean(),
      Booking.find(bookingQuery)
        .populate('guestId', guestContactFields)
        .populate('roomTypeId', 'name category')
        .populate('roomId', 'roomNumber floor housekeepingStatus')
        .populate('resortId', 'name')
        .sort({ checkIn: 1 })
        .limit(200)
        .lean(),
      Room.find({ ...resortFilter, isActive: true })
        .select('+assignedTo +cleaningChecklist')
        .populate<{ roomTypeId: { _id: string; name: string; maxGuests: number } | null }>(
          'roomTypeId', 'name category basePrice maxGuests'
        )
        .populate('resortId', 'name')
        .sort({ roomNumber: 1 })
        .lean(),
      ServiceRequest.find(ticketQuery)
        .populate('guestId', 'fullName email')
        .populate('bookingId', 'bookingCode')
        .populate('roomId', 'roomNumber')
        .populate('resortId', 'name')
        .populate('assignedTo', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(overdueOnly ? 0 : 60)
        .lean(),
      User.find({ ...staffResortFilter, role: 'staff', isActive: true })
        .select('fullName email assignedResortId')
        .sort({ fullName: 1 })
        .lean(),
    ]);

    // Audit records have no resort field. Only read events for the scoped tickets above.
    const ticketLogs = await AuditLog.find({
      entityType: 'ServiceRequest',
      entityId: { $in: tickets.map(ticket => String(ticket._id)) },
      action: { $in: ticketActions },
    }).select('entityId action details createdAt actorId actorRole actorEmail')
      .populate<{ actorId: { fullName: string } | null }>('actorId', 'fullName')
      .sort({ createdAt: 1, _id: 1 }).lean();

    const logsByTicket = new Map<string, typeof ticketLogs>();
    for (const log of ticketLogs) {
      if (!log.createdAt) continue;
      const logs = logsByTicket.get(log.entityId) ?? [];
      logs.push(log);
      logsByTicket.set(log.entityId, logs);
    }
    const ticketsWithActivity = tickets.map(ticket => {
      const logs = logsByTicket.get(String(ticket._id)) ?? [];
      const prefix = `Ticket "${ticket.title}" - `;
      const activity = logs.map(log => ({
        createdAt: log.createdAt,
        actor: log.actorRole === 'guest' ? 'Guest' : log.actorId?.fullName || log.actorEmail || null,
        description: log.action === 'SERVICE_REQUEST_CREATED' ? 'Ticket created'
          : log.details.startsWith(prefix) ? log.details.slice(prefix.length) : log.details,
      }));
      if (ticket.createdAt && !logs.some(log => log.action === 'SERVICE_REQUEST_CREATED')) {
        activity.unshift({ createdAt: ticket.createdAt, actor: null, description: 'Ticket created' });
        activity.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      }
      return { ...ticket, activity };
    });

    // Housekeeping filters narrow the room list, not the resort's occupancy.
    const counts: Record<HousekeepingStatus, number> = {
      occupied: 0, available: 0, dirty: 0, cleaning: 0, maintenance: 0,
    };
    for (const room of rooms) counts[room.housekeepingStatus]++;
    const occupancy = {
      total: rooms.length,
      ...counts,
      percentage: rooms.length ? Math.round(100 * counts.occupied / rooms.length) : 0,
    };

    const types = new Map<string, string>();
    const floors = new Set<number>();
    let maxGuests = 0;
    const status = Object.keys(counts).includes(roomStatusFilter) ? roomStatusFilter : '';
    const filteredRooms = rooms.filter(room => {
      const type = room.roomTypeId;
      floors.add(room.floor);
      if (type) {
        types.set(String(type._id), type.name);
        maxGuests = Math.max(maxGuests, type.maxGuests);
      }
      return (!status || room.housekeepingStatus === status)
        && (!roomFloorFilter || room.floor === Number(roomFloorFilter))
        && (!roomType || String(type?._id) === roomType)
        && (!roomGuests || (type?.maxGuests ?? 0) >= Number(roomGuests));
    });

    // Apply search filter in memory (booking code OR guest name)
    let filteredBookings = bookings;
    if (search && searchFilter) {
      const bookingCodeRegex = searchFilter.bookingCode as RegExp;
      const fullNameRegex = searchFilter.fullName as RegExp;
      filteredBookings = bookings.filter((b: Record<string, unknown>) => {
        const matchesCode = bookingCodeRegex.test(String(b.bookingCode));
        const guest = b.guestId as Record<string, unknown> | null;
        const matchesGuest = guest && fullNameRegex.test(String(guest.fullName));
        return matchesCode || matchesGuest;
      });
    }

    // Apply limit after filtering
    filteredBookings = filteredBookings.slice(0, 80);

    const upcomingDepartures = activeDepartures.filter(b => b.checkOut >= startOfToday);
    const checkoutTimes = new Map(resorts.map(r => [String(r._id), r.checkOutTime]));
    // Normal bookings store a date at noon UTC. Only approved extensions override the resort hour.
    const checkoutAlerts = activeDepartures.filter(b => b.checkOut < endOfToday).map(b => {
      const time = b.lateCheckoutStatus === 'approved' ? b.requestedCheckoutTime : checkoutTimes.get(String(b.resortId));
      const due = new Date(b.checkOut);
      if (time) {
        const [hours, minutes] = time.split(':').map(Number);
        due.setUTCHours(hours, minutes, 0, 0);
      }
      return { key: `checkout:${b._id}:${b.checkOut.getTime()}`,
        _id: b._id, guestName: b.guestId?.fullName, roomNumber: b.roomId?.roomNumber, due };
    });
    const expectedArrivals = upcomingArrivals.filter(b => b.checkIn < endOfToday).length;
    const expectedDepartures = upcomingDepartures.filter(b => b.checkOut < endOfToday).length;
    // Use the unfiltered overview collections so table filters never hide alerts.
    const notifications = resortId ? [
      ...checkoutAlerts.map(b => ({
        key: b.key,
        message: `Overdue checkout · Room ${b.roomNumber ?? 'unassigned'}`, due: b.due,
      })),
      ...pending.filter(t => t.priority === 'urgent').map(t => ({
        key: `urgent:${t._id}:${t.updatedAt.getTime()}`, message: `Urgent ticket · ${t.title}`,
      })),
      ...rooms.filter(r => ['dirty', 'cleaning'].includes(r.housekeepingStatus)).map(r => ({
        key: `cleaning:${r._id}:${r.updatedAt.getTime()}`,
        message: `Housekeeping · Room ${r.roomNumber} · ${r.housekeepingStatus}`,
      })),
      ...upcomingArrivals.map(b => ({
        key: `arrival:${b._id}:${b.checkIn.getTime()}`,
        message: `Upcoming arrival · ${b.bookingCode} · ${b.checkIn.toISOString().slice(0, 10)}`,
      })),
    ] : [];
    const read = new Set(notifications.length ? await NotificationRead.distinct('key', {
      resortId, userId: req.user!.userId, key: { $in: notifications.map(n => n.key) },
    }) : []);
    res.json({
      notifications: notifications.map(n => ({ ...n, read: read.has(n.key) })),
      activeResortId: resortId || null,
      upcomingArrivals,
      upcomingDepartures,
      checkoutDeadlines: checkoutAlerts.map(({ key, ...deadline }) => deadline),
      operations: { expectedArrivals, expectedDepartures, checkIns, checkouts, pendingTickets: pending.length },
      ticketDeadlines: pending.filter(t => t.createdAt).map(t => ({
        _id: t._id, priority: t.priority, assignee: t.assignedTo?.fullName,
        due: new Date(t.createdAt.getTime() + env.ticketHours[t.priority] * 3600000),
      })),
      resorts,
      bookings: filteredBookings,
      earlyCheckIns,
      lateCheckouts,
      specialRequests,
      rooms: filteredRooms,
      cleaningItems: CLEANING_ITEMS,
      roomOptions: {
        types: Array.from(types, ([id, name]) => ({ id, name })),
        floors: [...floors].sort((a, b) => a - b),
        maxGuests,
      },
      occupancy,
      tickets: ticketsWithActivity,
      staffUsers,
      appliedFilters: {
        search,
        status: statusFilter,
        view: viewFilter,
        ticketAssignee: ticketAssigneeFilter,
        ticketPriority: ticketPriorityFilter,
        ticketStatus: ticketStatusFilter,
        roomStatus: roomStatusFilter,
        roomFloor: roomFloorFilter,
        roomType,
        roomGuests,
      },
    });
  })
);

router.patch(
  ['/bookings/:id/early-check-in', '/bookings/:id/late-checkout'],
  validateBody(z.object({ decision: z.enum(['approved', 'rejected']) }).strict()),
  asyncHandler(async (req, res) => {
    const { role, assignedResortId } = req.user!;
    if (role !== 'admin' && !assignedResortId) throw new AppError(403, 'No assigned resort.');
    const scope = role === 'admin' ? {} : { resortId: assignedResortId };
    const booking = await Booking.findOne({ _id: req.params.id, ...scope });
    if (!booking) throw new AppError(404, 'Booking not found.');
    const { decision } = req.body;
    if (/\/late-checkout\/?$/i.test(req.path)) {
      const time = booking.requestedCheckoutTime;
      const day = new Date(booking.checkOut);
      day.setUTCHours(0, 0, 0, 0);
      if (booking.status !== 'checked_in' || booking.checkedOutAt || booking.lateCheckoutStatus !== 'pending' ||
          !time || day.getTime() < new Date().setUTCHours(0, 0, 0, 0)) {
        throw new AppError(409, 'An active stay with a pending late checkout request is required.');
      }
      const checkout = new Date(day);
      const [hours, minutes] = time.split(':').map(Number);
      checkout.setUTCHours(hours, minutes);
      if (decision === 'approved') {
        const resort = await Resort.findById(booking.resortId).select('checkInTime checkOutTime');
        if (!resort || time <= resort.checkOutTime || !booking.roomId) {
          throw new AppError(409, 'The requested checkout time is no longer eligible.');
        }
        // Booking dates are normalized to noon. Use the actual arrival time for same-day turnover.
        const next = await Booking.find({
          _id: { $ne: booking._id }, resortId: booking.resortId, roomId: booking.roomId,
          status: { $in: ['confirmed', 'checked_in'] },
          checkIn: { $lt: new Date(day.getTime() + 86400000) }, checkOut: { $gt: day },
        }).select('checkIn status earlyCheckInStatus requestedArrivalTime').lean();
        if (next.some(b => b.status === 'checked_in' || b.checkIn < day ||
          (b.earlyCheckInStatus === 'approved' && b.requestedArrivalTime ? b.requestedArrivalTime : resort.checkInTime) < time)) {
          throw new AppError(409, 'Late checkout conflicts with another booking for this room.');
        }
      }
      const updated = await Booking.findOneAndUpdate({
        _id: booking._id, resortId: booking.resortId, roomId: booking.roomId, checkOut: booking.checkOut,
        status: 'checked_in', checkedOutAt: null, lateCheckoutStatus: 'pending', requestedCheckoutTime: time,
      }, { $set: { lateCheckoutStatus: decision, ...(decision === 'approved' && { checkOut: checkout }) } },
      { new: true }).select('bookingCode status lateCheckoutStatus checkOut');
      if (!updated) throw new AppError(409, 'The booking changed. Refresh and try again.');
      await recordAudit({
        req, action: 'LATE_CHECKOUT_' + decision.toUpperCase(), entityType: 'Booking',
        entityId: booking.id, details: `Late checkout ${decision} for ${booking.bookingCode} at ${time}`,
      });
      res.json({ booking: updated });
      return;
    }
    if (booking.status !== 'confirmed' || booking.earlyCheckInStatus !== 'pending' || !booking.requestedArrivalTime) {
      throw new AppError(409, 'This booking has no eligible pending request.');
    }

    if (decision === 'approved') {
      const resort = await Resort.findById(booking.resortId).select('checkInTime status');
      if (!resort || resort.status !== 'active' || booking.requestedArrivalTime >= resort.checkInTime ||
          booking.checkIn.getTime() < new Date().setUTCHours(0, 0, 0, 0) || booking.checkedInAt || booking.checkedOutAt) {
        throw new AppError(409, 'This booking is not eligible for early check-in.');
      }
      const ready = await Room.exists({
        _id: booking.roomId, resortId: booking.resortId, roomTypeId: booking.roomTypeId,
        isActive: true, housekeepingStatus: 'available',
      });
      if (!ready) throw new AppError(409, 'The assigned room is not ready for early check-in.');
      const arrival = new Date(booking.checkIn);
      const [hour, minute] = booking.requestedArrivalTime.split(':').map(Number);
      arrival.setUTCHours(hour, minute, 0, 0);
      if (await Booking.exists({
        roomId: booking.roomId, resortId: booking.resortId, status: 'checked_in',
        lateCheckoutStatus: 'approved', checkOut: { $gt: arrival },
      })) throw new AppError(409, 'Early arrival conflicts with an approved late checkout.');
    }

    const updated = await Booking.findOneAndUpdate({
      _id: booking._id, resortId: booking.resortId, roomId: booking.roomId,
      status: 'confirmed', earlyCheckInStatus: 'pending', checkIn: booking.checkIn,
      requestedArrivalTime: booking.requestedArrivalTime,
    }, { $set: { earlyCheckInStatus: decision } }, { new: true }).select('bookingCode status earlyCheckInStatus');
    if (!updated) throw new AppError(409, 'The booking changed. Refresh and try again.');
    await recordAudit({
      req, action: 'EARLY_CHECK_IN_' + decision.toUpperCase(), entityType: 'Booking',
      entityId: booking.id, details: `Early check-in ${decision} for ${booking.bookingCode}`,
    });
    res.json({ booking: updated });
  })
);

router.patch(
  '/bookings/:id/fulfill-request',
  validateBody(z.object({ specialRequests: z.string().regex(/\S/).max(500) }).strict()),
  asyncHandler(async (req, res) => {
    const { role, assignedResortId } = req.user!;
    if (role !== 'admin' && !assignedResortId) throw new AppError(403, 'No assigned resort.');

    // Match the text staff reviewed so a guest edit cannot be fulfilled by mistake.
    const booking = await Booking.findOneAndUpdate(
      {
        _id: req.params.id,
        ...(role !== 'admin' && { resortId: assignedResortId }),
        status: { $in: ['confirmed', 'checked_in'] },
        specialRequests: req.body.specialRequests,
        specialRequestsFulfilled: { $ne: true },
      },
      { $set: { specialRequestsFulfilled: true } },
      { new: true }
    ).select('bookingCode specialRequestsFulfilled');
    if (!booking) throw new AppError(409, 'This request is no longer available. Refresh the dashboard.');
    await recordAudit({
      req, action: 'SPECIAL_REQUEST_FULFILLED', entityType: 'Booking',
      entityId: booking._id.toString(), details: `Fulfilled request for ${booking.bookingCode}`,
    });
    res.json({ booking });
  })
);

router.post(
  '/bookings/:id/check-in',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id)
      .populate('guestId', guestContactFields)
      .populate('roomTypeId', 'name category')
      .populate('roomId', 'roomNumber floor housekeepingStatus')
      .populate('resortId', 'name');
    if (!booking) throw new AppError(404, 'Booking not found.');

    // Enforce resort scope for non-admin users
    const userResortId = req.user?.assignedResortId;
    const bookingResortId = booking.resortId?._id?.toString() || booking.resortId?.toString();
    if (req.user?.role !== 'admin' && (!userResortId || bookingResortId !== userResortId)) {
      throw new AppError(403, 'Cannot check in bookings outside your assigned resort.');
    }

    if (booking.status !== 'confirmed') {
      throw new AppError(400, `Cannot check in a booking in "${booking.status}" status.`);
    }

    booking.status = 'checked_in';
    booking.checkedInAt = new Date();
    await booking.save();

    await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'occupied', assignedTo: null, cleaningChecklist: [] });

    await recordAudit({
      req,
      action: 'GUEST_CHECKED_IN',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `Checked in ${booking.bookingCode}`,
    });

    // Return populated booking for confirmation dialog details
    const populatedBooking = await Booking.findById(booking._id)
      .populate('guestId', guestContactFields)
      .populate('roomTypeId', 'name category')
      .populate('roomId', 'roomNumber floor housekeepingStatus')
      .populate('resortId', 'name')
      .lean();

    res.json({ booking: populatedBooking });
  })
);

router.post(
  '/bookings/:id/check-out',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id)
      .populate('guestId', guestContactFields)
      .populate('roomTypeId', 'name category')
      .populate('roomId', 'roomNumber floor housekeepingStatus')
      .populate('resortId', 'name');
    if (!booking) throw new AppError(404, 'Booking not found.');

    // Enforce resort scope for non-admin users
    const userResortId = req.user?.assignedResortId;
    const bookingResortId = booking.resortId?._id?.toString() || booking.resortId?.toString();
    if (req.user?.role !== 'admin' && (!userResortId || bookingResortId !== userResortId)) {
      throw new AppError(403, 'Cannot check out bookings outside your assigned resort.');
    }

    if (booking.status !== 'checked_in') {
      throw new AppError(400, `Cannot check out a booking in "${booking.status}" status.`);
    }

    booking.status = 'checked_out';
    booking.checkedOutAt = new Date();
    await booking.save();

    await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'dirty', assignedTo: null, cleaningChecklist: [] });

    await recordAudit({
      req,
      action: 'GUEST_CHECKED_OUT',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `Checked out ${booking.bookingCode}; room marked dirty`,
    });

    // Return populated booking for confirmation dialog details
    const populatedBooking = await Booking.findById(booking._id)
      .populate('guestId', guestContactFields)
      .populate('roomTypeId', 'name category')
      .populate('roomId', 'roomNumber floor housekeepingStatus')
      .populate('resortId', 'name')
      .lean();

    res.json({ booking: populatedBooking });
  })
);

router.patch(
  '/rooms/:id/status',
  validateBody(updateRoomStatusSchema),
  asyncHandler(async (req, res) => {
    const { housekeepingStatus, notes, assignedTo, cleaningItem, checked } = req.body;

    // Fetch current room to validate transition and resort scope
    const currentRoom = await Room.findById(req.params.id).select('+assignedTo');
    if (!currentRoom) throw new AppError(404, 'Room not found.');

    // Enforce resort scope for non-admin users
    const userResortId = req.user?.assignedResortId;
    const roomResortId = currentRoom.resortId.toString();
    if (req.user?.role !== 'admin' && (!userResortId || roomResortId !== userResortId)) {
      throw new AppError(403, 'Cannot modify rooms outside your assigned resort.');
    }

    if (!currentRoom.isActive) throw new AppError(409, 'This room is inactive.');
    if (cleaningItem) {
      const room = await Room.findOneAndUpdate(
        { _id: currentRoom._id, resortId: roomResortId, isActive: true, housekeepingStatus: 'cleaning' },
        checked ? { $addToSet: { cleaningChecklist: cleaningItem } } : { $pull: { cleaningChecklist: cleaningItem } },
        { new: true }
      ).select('+cleaningChecklist');
      if (!room) throw new AppError(409, 'Start cleaning before updating the checklist.');
      res.json({ room });
      return;
    }

    if (assignedTo) {
      if (!currentRoom.isActive || !(currentRoom.housekeepingStatus === 'dirty' ||
          (currentRoom.housekeepingStatus === 'cleaning' && currentRoom.assignedTo))) {
        throw new AppError(409, 'Select a dirty room or an assigned cleaning task.');
      }
      const staff = await User.findOne({ _id: assignedTo, role: 'staff', isActive: true }).select('fullName assignedResortId');
      if (!staff) throw new AppError(400, 'Select an active staff member.');
      if (staff.assignedResortId?.toString() !== roomResortId) {
        throw new AppError(403, 'Cleaning staff must belong to the room’s resort.');
      }
      if (currentRoom.assignedTo?.equals(staff._id)) throw new AppError(409, 'This task is already assigned to that staff member.');

      // A single assignee on the room keeps reassignment atomic.
      const room = await Room.findOneAndUpdate({
        _id: currentRoom._id, resortId: roomResortId, isActive: true,
        housekeepingStatus: currentRoom.housekeepingStatus, assignedTo: currentRoom.assignedTo ?? null,
      }, { $set: { assignedTo: staff._id } }, { new: true }).select('+assignedTo');
      if (!room) throw new AppError(409, 'The cleaning task changed. Refresh and try again.');
      await recordAudit({
        req, action: currentRoom.assignedTo ? 'CLEANING_REASSIGNED' : 'CLEANING_ASSIGNED',
        entityType: 'Room', entityId: room.id, details: `Room ${room.roomNumber} assigned to ${staff.fullName}`,
      });
      res.json({ room });
      return;
    }

    // Validate status transition if housekeepingStatus is being changed
    if (housekeepingStatus !== undefined) {
      const currentStatus = currentRoom.housekeepingStatus as HousekeepingStatus;
      
      // Prevent occupied rooms from being marked available directly
      if (currentStatus === 'occupied' && housekeepingStatus === 'available') {
        throw new AppError(400, 'Occupied rooms cannot be marked available directly. Check out the guest first.');
      }

      const allowedTransitions = VALID_ROOM_TRANSITIONS[currentStatus];
      if (!allowedTransitions.includes(housekeepingStatus)) {
        throw new AppError(
          400,
          `Invalid room status transition: "${currentStatus}" -> "${housekeepingStatus}". ` +
            `Allowed transitions from ${currentStatus}: ${allowedTransitions.join(', ')}`
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (housekeepingStatus !== undefined) {
      updateData.housekeepingStatus = housekeepingStatus;
      updateData.cleaningChecklist = [];
    }
    if (housekeepingStatus && housekeepingStatus !== 'cleaning') updateData.assignedTo = null;
    if (typeof notes === 'string') updateData.notes = notes;

    // Check the saved items in the same write that marks the room available.
    const completing = currentRoom.housekeepingStatus === 'cleaning' && housekeepingStatus === 'available';
    const room = await Room.findOneAndUpdate(
      {
        _id: currentRoom._id, resortId: roomResortId, isActive: true,
        housekeepingStatus: currentRoom.housekeepingStatus,
        ...(completing && { cleaningChecklist: { $all: [...CLEANING_ITEMS] } }),
      },
      updateData,
      { new: true }
    )
      .populate('roomTypeId', 'name category')
      .lean();

    if (!room) throw new AppError(409, completing ? 'Complete every cleaning item first.' : 'Room status changed. Refresh and try again.');

    const statusChange = housekeepingStatus !== undefined ? ` -> ${housekeepingStatus}` : '';
    const notesChange = notes ? ` (notes: ${notes})` : '';
    await recordAudit({
      req,
      action: 'ROOM_STATUS_UPDATED',
      entityType: 'Room',
      entityId: room._id.toString(),
      details: `Room ${room.roomNumber}${statusChange}${notesChange}`,
    });

    res.json({ room });
  })
);

router.post(
  '/tickets',
  validateBody(z.object({
    roomId: z.string().regex(/^[a-f0-9]{24}$/i),
    description: z.string().trim().min(3).max(500),
    priority: ticketPriority,
  }).strict()),
  asyncHandler(async (req, res) => {
    const { roomId, description, priority } = req.body;
    const room = await Room.findOne({ _id: roomId, isActive: true }).select('resortId roomNumber');
    if (!room) throw new AppError(404, 'Active room not found.');
    if (req.user!.role !== 'admin' && room.resortId.toString() !== req.user!.assignedResortId) {
      throw new AppError(403, 'Cannot report issues outside your assigned resort.');
    }
    const ticket = await ServiceRequest.create({
      roomId: room._id, resortId: room.resortId, reportedBy: req.user!.userId,
      category: 'maintenance', title: `Room ${room.roomNumber} maintenance`, notes: description, priority,
    });
    await recordAudit({
      req, action: 'SERVICE_REQUEST_CREATED', entityType: 'ServiceRequest',
      entityId: ticket.id, details: `${ticket.title} (${priority})`,
    });
    res.status(201).json({ ticket });
  })
);

router.patch(
  '/tickets/:id',
  validateBody(updateTicketSchema),
  asyncHandler(async (req, res) => {
    const { status, assignedTo, priority } = req.body;

    // Fetch current ticket for audit comparison
    const currentTicket = await ServiceRequest.findById(req.params.id);
    if (!currentTicket) throw new AppError(404, 'Service ticket not found.');
    if (req.user!.role !== 'admin' && currentTicket.resortId.toString() !== req.user!.assignedResortId) {
      throw new AppError(403, 'Cannot update tickets outside your assigned resort.');
    }

    const updateData: Record<string, unknown> = {};
    const auditDetails: string[] = [];

    if (status !== undefined && status !== currentTicket.status) {
      updateData.status = status;
      auditDetails.push(`status: ${currentTicket.status} -> ${status}`);
    }

    if (assignedTo !== undefined && assignedTo !== (currentTicket.assignedTo?.toString() ?? null)) {
      // Validate assignedTo is a valid staff user if provided
      if (assignedTo !== null) {
        const assignee = await User.findById(assignedTo);
        if (!assignee || assignee.role !== 'staff' || !assignee.isActive) {
          throw new AppError(400, 'Invalid staff assignee.');
        }
        // Ensure assignee is assigned to the same resort (or admin can override)
        const ticketResortId = currentTicket.resortId?._id
          ? currentTicket.resortId._id.toString()
          : currentTicket.resortId?.toString();
        if ((currentTicket.reportedBy || req.user!.role !== 'admin') && ticketResortId !== assignee.assignedResortId?.toString()) {
          throw new AppError(403, 'Cannot assign ticket to staff from a different resort.');
        }
      }
      updateData.assignedTo = assignedTo;
      const prevAssignee = currentTicket.assignedTo
        ? (await User.findById(currentTicket.assignedTo).select('fullName'))?.fullName || 'Unknown'
        : 'Unassigned';
      const newAssignee = assignedTo
        ? (await User.findById(assignedTo).select('fullName'))?.fullName || 'Unknown'
        : 'Unassigned';
      auditDetails.push(`assignee: ${prevAssignee} -> ${newAssignee}`);
    }

    if (priority !== undefined && priority !== currentTicket.priority) {
      updateData.priority = priority;
      auditDetails.push(`priority: ${currentTicket.priority} -> ${priority}`);
    }

    const ticket = await ServiceRequest.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    )
      .populate('guestId', 'fullName email')
      .populate('bookingId', 'bookingCode')
      .populate('roomId', 'roomNumber')
      .populate('assignedTo', 'fullName email')
      .populate('resortId', 'name')
      .lean();

    if (!ticket) throw new AppError(404, 'Service ticket not found.');

    if (auditDetails.length > 0) {
      await recordAudit({
        req,
        action: 'SERVICE_TICKET_UPDATED',
        entityType: 'ServiceRequest',
        entityId: ticket._id.toString(),
        details: `Ticket "${ticket.title}" - ${auditDetails.join(', ')}`,
      });
    }

    res.json({ ticket });
  })
);

export default router;
