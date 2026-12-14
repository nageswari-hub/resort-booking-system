import { Router } from 'express';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { Room } from '../models/Room.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { Resort } from '../models/Resort.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getScopedResortId, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../services/audit.js';

const router = Router();
router.use(requireAuth, requireRole('staff', 'manager', 'admin'));

const updateRoomStatusSchema = z.object({
  housekeepingStatus: z.enum(['available', 'occupied', 'dirty', 'cleaning', 'maintenance']),
  notes: z.string().max(300).optional(),
});

const updateTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved']),
});

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    const resortId = getScopedResortId(req, requestedResortId);

    const resortFilter = resortId ? { resortId } : {};

    const [resorts, bookings, rooms, tickets] = await Promise.all([
      Resort.find({ status: { $ne: 'archived' } }).select('name location').lean(),
      Booking.find({ ...resortFilter, status: { $in: ['confirmed', 'checked_in', 'checked_out'] } })
        .populate('guestId', 'fullName email phone')
        .populate('roomTypeId', 'name category')
        .populate('roomId', 'roomNumber floor housekeepingStatus')
        .populate('resortId', 'name')
        .sort({ checkIn: 1 })
        .limit(80)
        .lean(),
      Room.find({ ...resortFilter, isActive: true })
        .populate('roomTypeId', 'name category basePrice')
        .populate('resortId', 'name')
        .sort({ roomNumber: 1 })
        .lean(),
      ServiceRequest.find(resortFilter)
        .populate('guestId', 'fullName email')
        .populate('bookingId', 'bookingCode')
        .populate('roomId', 'roomNumber')
        .populate('resortId', 'name')
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
    ]);

    res.json({
      activeResortId: resortId || null,
      resorts,
      bookings,
      rooms,
      tickets,
    });
  })
);

router.post(
  '/bookings/:id/check-in',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError(404, 'Booking not found.');

    if (booking.status !== 'confirmed') {
      throw new AppError(400, `Cannot check in a booking in "${booking.status}" status.`);
    }

    booking.status = 'checked_in';
    booking.checkedInAt = new Date();
    await booking.save();

    await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'occupied' });

    await recordAudit({
      req,
      action: 'GUEST_CHECKED_IN',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `Checked in ${booking.bookingCode}`,
    });

    res.json({ booking });
  })
);

router.post(
  '/bookings/:id/check-out',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError(404, 'Booking not found.');

    if (booking.status !== 'checked_in') {
      throw new AppError(400, `Cannot check out a booking in "${booking.status}" status.`);
    }

    booking.status = 'checked_out';
    booking.checkedOutAt = new Date();
    await booking.save();

    await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'dirty' });

    await recordAudit({
      req,
      action: 'GUEST_CHECKED_OUT',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `Checked out ${booking.bookingCode}; room marked dirty`,
    });

    res.json({ booking });
  })
);

router.patch(
  '/rooms/:id/status',
  validateBody(updateRoomStatusSchema),
  asyncHandler(async (req, res) => {
    const { housekeepingStatus, notes } = req.body;
    const room = await Room.findByIdAndUpdate(
      req.params.id,
      {
        housekeepingStatus,
        ...(typeof notes === 'string' ? { notes } : {}),
      },
      { new: true }
    )
      .populate('roomTypeId', 'name category')
      .lean();

    if (!room) throw new AppError(404, 'Room not found.');

    await recordAudit({
      req,
      action: 'ROOM_STATUS_UPDATED',
      entityType: 'Room',
      entityId: room._id.toString(),
      details: `Room ${room.roomNumber} -> ${housekeepingStatus}`,
    });

    res.json({ room });
  })
);

router.patch(
  '/tickets/:id',
  validateBody(updateTicketSchema),
  asyncHandler(async (req, res) => {
    const ticket = await ServiceRequest.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status, assignedTo: req.user!.userId },
      { new: true }
    )
      .populate('guestId', 'fullName email')
      .populate('bookingId', 'bookingCode')
      .populate('roomId', 'roomNumber')
      .lean();

    if (!ticket) throw new AppError(404, 'Service ticket not found.');

    await recordAudit({
      req,
      action: 'SERVICE_TICKET_UPDATED',
      entityType: 'ServiceRequest',
      entityId: ticket._id.toString(),
      details: `Ticket "${ticket.title}" -> ${req.body.status}`,
    });

    res.json({ ticket });
  })
);

export default router;
