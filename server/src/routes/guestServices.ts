import { Router } from 'express';
import { z } from 'zod';
import { Booking } from '../models/Booking.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../services/audit.js';

const router = Router();
router.use(requireAuth);

const createRequestSchema = z.object({
  bookingId: z.string().min(1),
  category: z.enum(['housekeeping', 'concierge', 'dining', 'spa', 'maintenance']),
  title: z.string().min(3).max(120),
  notes: z.string().max(500).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const requests = await ServiceRequest.find({ guestId: req.user!.userId })
      .populate('resortId', 'name')
      .populate('bookingId', 'bookingCode')
      .populate('roomId', 'roomNumber')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ requests });
  })
);

router.post(
  '/',
  validateBody(createRequestSchema),
  asyncHandler(async (req, res) => {
    const { bookingId, category, title, notes, priority } = req.body;

    const booking = await Booking.findById(bookingId);
    if (!booking) throw new AppError(404, 'Booking not found.');

    if (booking.guestId.toString() !== req.user!.userId && req.user!.role === 'guest') {
      throw new AppError(403, 'You can only request services for your own reservations.');
    }
    if (['staff', 'manager'].includes(req.user!.role) && booking.resortId.toString() !== req.user!.assignedResortId) {
      throw new AppError(403, 'Cannot request services outside your assigned resort.');
    }
    if (booking.status === 'cancelled') {
      throw new AppError(400, 'Cannot submit service requests for a cancelled booking.');
    }

    const request = await ServiceRequest.create({
      resortId: booking.resortId,
      bookingId: booking._id,
      roomId: booking.roomId,
      guestId: booking.guestId,
      category,
      title,
      notes: notes || '',
      priority: priority || 'normal',
      status: 'open',
    });

    await recordAudit({
      req,
      action: 'SERVICE_REQUEST_CREATED',
      entityType: 'ServiceRequest',
      entityId: request._id.toString(),
      details: `${category}: ${title} (Booking ${booking.bookingCode})`,
    });

    const populated = await ServiceRequest.findById(request._id)
      .populate('resortId', 'name')
      .populate('bookingId', 'bookingCode')
      .populate('roomId', 'roomNumber')
      .lean();

    res.status(201).json({ request: populated });
  })
);

export default router;
