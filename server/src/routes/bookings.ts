import { Router } from 'express';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { Resort } from '../models/Resort.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createAtomicBooking } from '../services/availability.js';
import { recordAudit } from '../services/audit.js';

const router = Router();

const createBookingSchema = z.object({
  resortId: z.string().min(1),
  roomTypeId: z.string().min(1),
  checkIn: z.string().min(1),
  checkOut: z.string().min(1),
  guestsCount: z.number().int().min(1).max(12),
  addOnCodes: z.array(z.string()).optional(),
  specialRequests: z.string().max(500).optional(),
  requestedArrivalTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
});

const updateBookingSchema = z
  .object({
    specialRequests: z.string().trim().max(500),
  })
  .strict()
  .or(z.object({ requestedCheckoutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).strict());

router.use(requireAuth);

router.get(
  '/my',
  asyncHandler(async (req, res) => {
    const bookings = await Booking.find({ guestId: req.user!.userId })
      .populate('resortId', 'name slug location country heroImage checkInTime checkOutTime')
      .populate('roomTypeId', 'name category images basePrice')
      .populate('roomId', 'roomNumber floor housekeepingStatus')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ bookings });
  })
);

router.post(
  '/',
  validateBody(createBookingSchema),
  asyncHandler(async (req, res) => {
    const { resortId, roomTypeId, checkIn, checkOut, guestsCount, addOnCodes, specialRequests } =
      req.body;

    const { booking, roomType, assignedRoom } = await createAtomicBooking({
      resortId,
      roomTypeId,
      guestId: req.user!.userId,
      checkInInput: checkIn,
      requestedArrivalTime: req.body.requestedArrivalTime,
      checkOutInput: checkOut,
      guestsCount,
      addOnCodes,
      specialRequests,
    });

    await recordAudit({
      req,
      action: 'BOOKING_CREATED',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `${booking.bookingCode} (${roomType.name}, Room ${assignedRoom.roomNumber}) for ${booking.nights} nights ($${booking.pricingBreakdown.totalAmount})`,
    });

    const populated = await Booking.findById(booking._id)
      .populate('resortId', 'name slug location country heroImage checkInTime checkOutTime')
      .populate('roomTypeId', 'name category images basePrice')
      .populate('roomId', 'roomNumber floor')
      .lean();

    res.status(201).json({ booking: populated });
  })
);

router.patch(
  '/:id',
  requireRole('guest'),
  validateBody(updateBookingSchema),
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError(404, 'Booking not found.');

    if (booking.guestId.toString() !== req.user!.userId) {
      throw new AppError(403, 'You can only update your own reservations.');
    }
    const { requestedCheckoutTime } = req.body;
    if (requestedCheckoutTime) {
      const resort = await Resort.findById(booking.resortId).select('checkOutTime');
      if (!resort || requestedCheckoutTime <= resort.checkOutTime) {
        throw new AppError(400, 'Choose a time after standard checkout.');
      }
      const updated = await Booking.findOneAndUpdate({
        _id: booking._id, guestId: req.user!.userId, status: 'checked_in', checkedOutAt: null,
        checkOut: { $gte: new Date().setUTCHours(0, 0, 0, 0) },
        lateCheckoutStatus: { $exists: false },
      }, { $set: { requestedCheckoutTime, lateCheckoutStatus: 'pending' } }, { new: true });
      if (!updated) throw new AppError(409, 'Late checkout requires an active stay without an existing request.');
      res.json({ booking: updated });
      return;
    }
    if (!['confirmed', 'checked_in'].includes(booking.status)) {
      throw new AppError(400, 'Cannot modify a cancelled or completed reservation.');
    }

    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        guestId: req.user!.userId,
        status: { $in: ['confirmed', 'checked_in'] },
      },
      { $set: {
        specialRequests: req.body.specialRequests,
        ...(booking.specialRequests !== req.body.specialRequests && { specialRequestsFulfilled: false }),
      } },
      { new: true, runValidators: true }
    );
    if (!updatedBooking) {
      throw new AppError(400, 'Cannot modify a cancelled or completed reservation.');
    }

    res.json({ booking: updatedBooking });
  })
);

router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new AppError(404, 'Booking not found.');

    if (booking.guestId.toString() !== req.user!.userId && !['staff', 'manager', 'admin'].includes(req.user!.role)) {
      throw new AppError(403, 'Not authorized to cancel this booking.');
    }
    if (booking.status === 'checked_in' || booking.status === 'checked_out') {
      throw new AppError(400, 'Cannot cancel a stay that has already checked in or completed.');
    }
    if (booking.status === 'cancelled') {
      throw new AppError(400, 'Booking is already cancelled.');
    }

    booking.status = 'cancelled';
    booking.paymentStatus = 'refunded';
    booking.cancelledAt = new Date();
    await booking.save();

    await recordAudit({
      req,
      action: 'BOOKING_CANCELLED',
      entityType: 'Booking',
      entityId: booking._id.toString(),
      details: `Cancelled booking ${booking.bookingCode}`,
    });

    res.json({ booking });
  })
);

export default router;
