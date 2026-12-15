import { Router } from 'express';
import mongoose from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { Room } from '../models/Room.js';
import { Booking } from '../models/Booking.js';
import { PricingRule } from '../models/PricingRule.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getScopedResortId, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getResortAnalytics } from '../services/analytics.js';
import { recordAudit } from '../services/audit.js';

const router = Router();
router.use(requireAuth, requireRole('manager', 'admin'));

const amenityItemSchema = z.string().trim().min(2).max(60);

function validateUniqueAmenities(amenities?: string[]) {
  if (!amenities) return;
  const seen = new Set<string>();
  for (const item of amenities) {
    const key = item.trim().toLowerCase();
    if (seen.has(key)) {
      throw new AppError(400, `Duplicate amenity "${item.trim()}" is not allowed.`);
    }
    seen.add(key);
  }
}

const createRoomTypeSchema = z.object({
  resortId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(100),
  category: z.enum(['suite', 'villa', 'cabana', 'penthouse']),
  description: z.string().trim().min(10),
  basePrice: z.number().min(50),
  maxGuests: z.number().int().min(1).max(12),
  sizeSqFt: z.number().int().min(200).optional(),
  bedConfig: z.string().trim().optional(),
  amenities: z.array(amenityItemSchema).optional(),
  imageUrl: z.string().trim().url().optional().or(z.literal('')),
  active: z.boolean().optional(),
});

const updateRoomTypeSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  category: z.enum(['suite', 'villa', 'cabana', 'penthouse']).optional(),
  description: z.string().trim().min(10).optional(),
  basePrice: z.number().min(50).optional(),
  maxGuests: z.number().int().min(1).max(12).optional(),
  amenities: z.array(amenityItemSchema).optional(),
  imageUrl: z.string().trim().url().optional().or(z.literal('')),
  active: z.boolean().optional(),
});

const createRoomSchema = z.object({
  resortId: z.string().min(1).optional(),
  roomTypeId: z.string().min(1),
  roomNumber: z.string().trim().min(1).max(20),
  floor: z.number().int().min(1).max(50).optional(),
  housekeepingStatus: z
    .enum(['available', 'occupied', 'dirty', 'cleaning', 'maintenance'])
    .optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(300).optional(),
});

const createPricingRuleSchema = z.object({
  resortId: z.string().min(1),
  roomTypeId: z.string().nullable().optional(),
  title: z.string().min(2).max(100),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  multiplier: z.number().min(0.3).max(5.0),
  fixedAdjustment: z.number().default(0),
});

router.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view inventory and analytics for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);

    const [analytics, resorts, roomTypes, rooms, pricingRules] = await Promise.all([
      getResortAnalytics(resortId),
      Resort.find({ status: { $ne: 'archived' } }).select('name location').lean(),
      RoomType.find(resortId ? { resortId } : {}).sort({ basePrice: 1 }).lean(),
      Room.find(resortId ? { resortId } : {})
        .populate('roomTypeId', 'name category')
        .sort({ roomNumber: 1 })
        .lean(),
      PricingRule.find(resortId ? { resortId } : {})
        .populate('roomTypeId', 'name')
        .sort({ startDate: 1 })
        .lean(),
    ]);

    const categoryInventorySummary = roomTypes.map((rt) => {
      const rtId = rt._id.toString();
      const matchingRooms = rooms.filter((r) => {
        const ref = r.roomTypeId as unknown as { _id?: { toString(): string } } | { toString(): string } | null;
        const refId = ref && typeof ref === 'object' && '_id' in ref && ref._id ? ref._id.toString() : ref?.toString();
        return refId === rtId;
      });

      const totalRooms = matchingRooms.length;
      const activeRooms = matchingRooms.filter((r) => r.isActive !== false).length;
      const inactiveRooms = matchingRooms.filter((r) => r.isActive === false).length;
      const availableRooms = matchingRooms.filter(
        (r) => r.isActive !== false && r.housekeepingStatus === 'available'
      ).length;
      const occupiedRooms = matchingRooms.filter(
        (r) => r.isActive !== false && r.housekeepingStatus === 'occupied'
      ).length;
      const maintenanceRooms = matchingRooms.filter(
        (r) => r.isActive !== false && r.housekeepingStatus === 'maintenance'
      ).length;
      const occupancyPercentage = activeRooms > 0 ? Math.round((occupiedRooms / activeRooms) * 100) : 0;

      return {
        roomTypeId: rtId,
        name: rt.name,
        category: rt.category,
        basePrice: rt.basePrice,
        active: rt.active !== false,
        totalRooms,
        activeRooms,
        availableRooms,
        occupiedRooms,
        maintenanceRooms,
        inactiveRooms,
        occupancyPercentage,
      };
    });

    res.json({
      activeResortId: resortId || null,
      resorts,
      analytics,
      roomTypes,
      rooms,
      pricingRules,
      categoryInventorySummary,
    });
  })
);

router.get(
  '/availability-heatmap',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view availability for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    if (!resortId) {
      return res.json({ startDate: '', days: 14, dates: [], categories: [] });
    }

    const daysParam = Number(req.query.days ?? 14);
    if (!Number.isInteger(daysParam) || daysParam < 1 || daysParam > 31) {
      throw new AppError(400, 'days must be an integer between 1 and 31');
    }

    const startStr = (req.query.startDate as string | undefined) || new Date().toISOString().slice(0, 10);
    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime())) {
      throw new AppError(400, 'Invalid startDate format. Use YYYY-MM-DD.');
    }

    const windowEnd = new Date(windowStart);
    windowEnd.setUTCDate(windowEnd.getUTCDate() + daysParam);

    const [roomTypes, rooms, bookings] = await Promise.all([
      RoomType.find({ resortId }).sort({ basePrice: 1 }).lean(),
      Room.find({ resortId }).select('roomTypeId isActive housekeepingStatus').lean(),
      Booking.find({
        resortId,
        status: { $in: ['pending', 'confirmed', 'checked_in'] },
        checkIn: { $lt: windowEnd },
        checkOut: { $gt: windowStart },
      })
        .select('roomTypeId checkIn checkOut')
        .lean(),
    ]);

    const dates: string[] = [];
    for (let i = 0; i < daysParam; i++) {
      const d = new Date(windowStart);
      d.setUTCDate(d.getUTCDate() + i);
      dates.push(d.toISOString().slice(0, 10));
    }

    const categories = roomTypes.map((rt) => {
      const rtId = rt._id.toString();
      const rtRooms = rooms.filter((r) => r.roomTypeId.toString() === rtId);
      const totalRooms = rtRooms.length;
      const outOfServiceRooms = rtRooms.filter(
        (r) => r.isActive === false || r.housekeepingStatus === 'maintenance'
      ).length;
      const sellableRooms = Math.max(0, totalRooms - outOfServiceRooms);
      const rtBookings = bookings.filter((b) => b.roomTypeId.toString() === rtId);

      const daily = dates.map((dateStr) => {
        const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
        const dayEnd = new Date(dayStart);
        dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

        const bookedRooms = rtBookings.filter(
          (b) => new Date(b.checkIn) < dayEnd && new Date(b.checkOut) > dayStart
        ).length;
        const availableRooms = Math.max(0, sellableRooms - bookedRooms);
        const availabilityPercentage =
          sellableRooms > 0 ? Math.round((availableRooms / sellableRooms) * 100) : 0;

        return {
          date: dateStr,
          totalRooms,
          sellableRooms,
          bookedRooms,
          outOfServiceRooms,
          availableRooms,
          availabilityPercentage,
        };
      });

      return {
        roomTypeId: rtId,
        name: rt.name,
        category: rt.category,
        basePrice: rt.basePrice,
        daily,
      };
    });

    res.json({
      startDate: startStr,
      days: daysParam,
      dates,
      categories,
    });
  })
);

router.get(
  '/revenue-trends',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view revenue trends for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date();
    defaultStart.setUTCDate(defaultStart.getUTCDate() - 29);
    const startStr = (req.query.startDate as string | undefined) || defaultStart.toISOString().slice(0, 10);
    const endStr = (req.query.endDate as string | undefined) || todayStr;

    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (windowStart > windowEndInclusive) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    const diffDays = Math.round((windowEndInclusive.getTime() - windowStart.getTime()) / 86400000) + 1;
    if (diffDays > 366) {
      throw new AppError(400, 'Date range cannot exceed 366 days.');
    }

    const windowEndExclusive = new Date(windowEndInclusive);
    windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);

    const prevStart = new Date(windowStart);
    prevStart.setUTCDate(prevStart.getUTCDate() - diffDays);

    const matchBase: Record<string, unknown> = {
      status: { $ne: 'cancelled' },
    };
    if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
      matchBase.resortId = new mongoose.Types.ObjectId(resortId);
    }

    const [dailyAgg, weeklyAgg, prevAgg] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            ...matchBase,
            checkIn: { $gte: windowStart, $lt: windowEndExclusive },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$checkIn', timezone: 'UTC' } },
            revenue: { $sum: '$pricingBreakdown.totalAmount' },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Booking.aggregate([
        {
          $match: {
            ...matchBase,
            checkIn: { $gte: windowStart, $lt: windowEndExclusive },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%G-W%V', date: '$checkIn', timezone: 'UTC' } },
            revenue: { $sum: '$pricingBreakdown.totalAmount' },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Booking.aggregate([
        {
          $match: {
            ...matchBase,
            checkIn: { $gte: prevStart, $lt: windowStart },
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$pricingBreakdown.totalAmount' },
            bookings: { $sum: 1 },
          },
        },
      ]),
    ]);

    const daily = dailyAgg.map((d) => ({
      date: d._id as string,
      revenue: Math.round((d.revenue as number) * 100) / 100,
      bookings: d.bookings as number,
    }));

    const weekly = weeklyAgg.map((w) => ({
      week: w._id as string,
      revenue: Math.round((w.revenue as number) * 100) / 100,
      bookings: w.bookings as number,
    }));

    const totalRevenue = Math.round(daily.reduce((sum, d) => sum + d.revenue, 0) * 100) / 100;
    const totalBookings = daily.reduce((sum, d) => sum + d.bookings, 0);

    const prevRow = prevAgg[0];
    const previousPeriodTotalRevenue = prevRow
      ? Math.round((prevRow.totalRevenue as number) * 100) / 100
      : null;
    const changePercentage =
      previousPeriodTotalRevenue !== null && previousPeriodTotalRevenue > 0
        ? Math.round(((totalRevenue - previousPeriodTotalRevenue) / previousPeriodTotalRevenue) * 1000) / 10
        : null;

    res.json({
      startDate: startStr,
      endDate: endStr,
      revenueRule: 'Sum of pricingBreakdown.totalAmount for non-cancelled bookings by checkIn date (UTC).',
      totalRevenue,
      totalBookings,
      previousPeriodTotalRevenue,
      changePercentage,
      daily,
      weekly,
    });
  })
);

router.post(
  '/room-types',
  validateBody(createRoomTypeSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;

    if (!isAdmin) {
      if (!assignedResortId) {
        throw new AppError(403, 'No resort assigned to this manager account');
      }
      if (req.body.resortId && req.body.resortId !== assignedResortId) {
        throw new AppError(403, 'You can only create room categories for your assigned resort');
      }
    }

    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) {
      throw new AppError(400, 'resortId is required');
    }

    const resort = await Resort.findById(targetResortId).select('_id').lean();
    if (!resort) {
      throw new AppError(404, 'Resort not found');
    }

    const escapedName = req.body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await RoomType.findOne({
      resortId: targetResortId,
      name: { $regex: new RegExp(`^${escapedName}$`, 'i') },
    })
      .select('_id')
      .lean();

    if (duplicate) {
      throw new AppError(409, 'A room category with this name already exists in this resort');
    }

    validateUniqueAmenities(req.body.amenities);

    const defaultImage =
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80';
    const imageUrl = req.body.imageUrl?.trim();

    const roomType = await RoomType.create({
      resortId: targetResortId,
      name: req.body.name,
      category: req.body.category,
      description: req.body.description,
      basePrice: req.body.basePrice,
      maxGuests: req.body.maxGuests,
      sizeSqFt: req.body.sizeSqFt,
      bedConfig: req.body.bedConfig,
      amenities: req.body.amenities ?? [],
      active: req.body.active ?? true,
      images: [imageUrl || defaultImage],
    });

    await recordAudit({
      req,
      action: 'ROOM_TYPE_CREATED',
      entityType: 'RoomType',
      entityId: roomType._id.toString(),
      details: `${roomType.name} ($${roomType.basePrice}/night)`,
    });

    res.status(201).json({ roomType });
  })
);

router.patch(
  '/room-types/:id',
  validateBody(updateRoomTypeSchema),
  asyncHandler(async (req, res) => {
    const existing = await RoomType.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Room category not found.');

    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin) {
      if (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId) {
        throw new AppError(403, 'You can only edit room categories for your assigned resort');
      }
    }

    if (req.body.name) {
      const escapedName = req.body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const duplicate = await RoomType.findOne({
        _id: { $ne: existing._id },
        resortId: existing.resortId,
        name: { $regex: new RegExp(`^${escapedName}$`, 'i') },
      })
        .select('_id')
        .lean();
      if (duplicate) {
        throw new AppError(409, 'A room category with this name already exists in this resort');
      }
    }

    validateUniqueAmenities(req.body.amenities);

    const updateData: Record<string, unknown> = { ...req.body };
    if (req.body.imageUrl !== undefined) {
      const trimmedUrl = req.body.imageUrl.trim();
      if (trimmedUrl) {
        updateData.images = [trimmedUrl];
      }
      delete updateData.imageUrl;
    }

    const roomType = await RoomType.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });
    if (!roomType) throw new AppError(404, 'Room category not found.');

    await recordAudit({
      req,
      action: 'ROOM_TYPE_UPDATED',
      entityType: 'RoomType',
      entityId: roomType._id.toString(),
      details: `Updated ${roomType.name} ($${roomType.basePrice}/night)`,
    });

    res.json({ roomType });
  })
);

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'room-categories');

const uploadImageSchema = z.object({
  mimeType: z.string().min(1),
  dataBase64: z.string().min(1),
});

async function removeLocalImageIfOwned(imageUrl?: string) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/room-categories/')) return;
  const fileName = path.basename(imageUrl);
  const filePath = path.join(UPLOADS_DIR, fileName);
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore if file already missing
  }
}

router.post(
  '/room-types/:id/image',
  validateBody(uploadImageSchema),
  asyncHandler(async (req, res) => {
    const existing = await RoomType.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Room category not found.');

    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin) {
      if (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId) {
        throw new AppError(403, 'You can only manage images for your assigned resort');
      }
    }

    const ext = ALLOWED_IMAGE_MIME[req.body.mimeType];
    if (!ext) {
      throw new AppError(400, 'Invalid image type. Allowed types: JPEG, PNG, WebP.');
    }

    const rawBase64 = req.body.dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
      throw new AppError(400, 'Image size must be between 1 byte and 5MB.');
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const fileName = `${crypto.randomUUID()}.${ext}`;
    await fs.writeFile(path.join(UPLOADS_DIR, fileName), buffer);

    for (const oldImg of existing.images || []) {
      await removeLocalImageIfOwned(oldImg);
    }

    const imageUrl = `/uploads/room-categories/${fileName}`;
    existing.images = [imageUrl];
    await existing.save();

    await recordAudit({
      req,
      action: 'ROOM_TYPE_IMAGE_UPDATED',
      entityType: 'RoomType',
      entityId: existing._id.toString(),
      details: `Updated image for ${existing.name}`,
    });

    res.json({ roomType: existing, imageUrl });
  })
);

router.delete(
  '/room-types/:id/image',
  asyncHandler(async (req, res) => {
    const existing = await RoomType.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Room category not found.');

    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin) {
      if (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId) {
        throw new AppError(403, 'You can only manage images for your assigned resort');
      }
    }

    for (const oldImg of existing.images || []) {
      await removeLocalImageIfOwned(oldImg);
    }

    existing.images = [];
    await existing.save();

    await recordAudit({
      req,
      action: 'ROOM_TYPE_IMAGE_REMOVED',
      entityType: 'RoomType',
      entityId: existing._id.toString(),
      details: `Removed image for ${existing.name}`,
    });

    res.json({ roomType: existing });
  })
);

router.post(
  '/rooms',
  validateBody(createRoomSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;

    if (!isAdmin) {
      if (!assignedResortId) {
        throw new AppError(403, 'No resort assigned to this manager account');
      }
      if (req.body.resortId && req.body.resortId !== assignedResortId) {
        throw new AppError(403, 'You can only add rooms to your assigned resort');
      }
    }

    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) {
      throw new AppError(400, 'resortId is required');
    }

    const roomType = await RoomType.findOne({
      _id: req.body.roomTypeId,
      resortId: targetResortId,
    })
      .select('_id')
      .lean();
    if (!roomType) {
      throw new AppError(400, 'Selected room category does not belong to this resort');
    }

    const escapedNum = req.body.roomNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Room.findOne({
      resortId: targetResortId,
      roomNumber: { $regex: new RegExp(`^${escapedNum}$`, 'i') },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw new AppError(409, `Room number "${req.body.roomNumber}" already exists in this resort`);
    }

    const room = await Room.create({
      resortId: targetResortId,
      roomTypeId: req.body.roomTypeId,
      roomNumber: req.body.roomNumber,
      floor: req.body.floor ?? 1,
      housekeepingStatus: req.body.housekeepingStatus ?? 'available',
      isActive: req.body.isActive ?? true,
      notes: req.body.notes ?? '',
    });

    await recordAudit({
      req,
      action: 'ROOM_CREATED',
      entityType: 'Room',
      entityId: room._id.toString(),
      details: `Room ${room.roomNumber} (Floor ${room.floor})`,
    });
    await recordAudit({
      req,
      action: 'ROOM_UNIT_ADDED',
      entityType: 'Room',
      entityId: room._id.toString(),
      details: `Added unit ${room.roomNumber}`,
    });
    res.status(201).json({ room });
  })
);

const updateRoomSchema = z.object({
  roomNumber: z.string().trim().min(1).max(20).optional(),
  floor: z.number().int().min(1).max(50).optional(),
  roomTypeId: z.string().min(1).optional(),
  housekeepingStatus: z
    .enum(['available', 'occupied', 'dirty', 'cleaning', 'maintenance'])
    .optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(300).optional(),
});

router.patch(
  '/rooms/:id',
  validateBody(updateRoomSchema),
  asyncHandler(async (req, res) => {
    const existing = await Room.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Room not found.');

    const isAdmin = req.user?.role === 'admin';
    if (!isAdmin) {
      if (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId) {
        throw new AppError(403, 'You can only edit rooms in your assigned resort');
      }
    }

    if (req.body.roomTypeId) {
      const roomType = await RoomType.findOne({
        _id: req.body.roomTypeId,
        resortId: existing.resortId,
      })
        .select('_id')
        .lean();
      if (!roomType) {
        throw new AppError(400, 'Selected room category does not belong to this resort');
      }
    }

    if (req.body.roomNumber) {
      const escapedNum = req.body.roomNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const duplicate = await Room.findOne({
        _id: { $ne: existing._id },
        resortId: existing.resortId,
        roomNumber: { $regex: new RegExp(`^${escapedNum}$`, 'i') },
      })
        .select('_id')
        .lean();
      if (duplicate) {
        throw new AppError(409, `Room number "${req.body.roomNumber}" already exists in this resort`);
      }
    }

    const changingCategory =
      req.body.roomTypeId && req.body.roomTypeId !== existing.roomTypeId.toString();
    const deactivating = req.body.isActive === false;
    const settingMaintenance = req.body.housekeepingStatus === 'maintenance';

    if (changingCategory || deactivating || settingMaintenance) {
      const conflictingBooking = await Booking.findOne({
        assignedRoomId: existing._id,
        $or: [
          { status: 'checked_in' },
          { status: 'confirmed', checkOut: { $gte: new Date() } },
        ],
      })
        .select('_id bookingCode status')
        .lean();

      if (conflictingBooking) {
        throw new AppError(
          409,
          `Cannot change category or deactivate room while booking ${conflictingBooking.bookingCode} is active or upcoming`
        );
      }
    }

    const room = await Room.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!room) throw new AppError(404, 'Room not found.');

    await recordAudit({
      req,
      action: 'ROOM_UPDATED',
      entityType: 'Room',
      entityId: room._id.toString(),
      details: `Updated Room ${room.roomNumber} (Floor ${room.floor})`,
    });

    res.json({ room });
  })
);

router.post(
  '/pricing-rules',
  validateBody(createPricingRuleSchema),
  asyncHandler(async (req, res) => {
    const start = new Date(req.body.startDate);
    const end = new Date(req.body.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new AppError(400, 'End date must be after start date.');
    }

    const rule = await PricingRule.create({
      ...req.body,
      roomTypeId: req.body.roomTypeId || null,
      startDate: start,
      endDate: end,
    });

    await recordAudit({
      req,
      action: 'PRICING_RULE_CREATED',
      entityType: 'PricingRule',
      entityId: rule._id.toString(),
      details: `${rule.title} (x${rule.multiplier}, +$${rule.fixedAdjustment})`,
    });

    res.status(201).json({ pricingRule: rule });
  })
);

router.patch(
  '/pricing-rules/:id/toggle',
  asyncHandler(async (req, res) => {
    const rule = await PricingRule.findById(req.params.id);
    if (!rule) throw new AppError(404, 'Pricing rule not found.');
    rule.active = !rule.active;
    await rule.save();
    res.json({ pricingRule: rule });
  })
);

router.get(
  '/room-type-performance',
  '/booking-pickup-pace',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view room-type performance for your assigned resort');
      throw new AppError(403, 'You can only view booking pickup pace for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date();
    defaultStart.setUTCDate(defaultStart.getUTCDate() - 29);
    const startStr = (req.query.startDate as string | undefined) || defaultStart.toISOString().slice(0, 10);
    const endStr = (req.query.endDate as string | undefined) || todayStr;

    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (windowStart > windowEndInclusive) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    const diffDays = Math.round((windowEndInclusive.getTime() - windowStart.getTime()) / 86400000) + 1;
    if (diffDays > 366) {
      throw new AppError(400, 'Date range cannot exceed 366 days.');
    }

    const windowEndExclusive = new Date(windowEndInclusive);
    windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);

    const resortFilter: Record<string, unknown> = {};
    if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
      resortFilter.resortId = new mongoose.Types.ObjectId(resortId);
    }

    const [roomTypes, roomAgg, bookingAgg] = await Promise.all([
      RoomType.find(resortFilter).sort({ basePrice: 1 }).lean(),
      Room.aggregate([
        { $match: { ...resortFilter, isActive: { $ne: false } } },
        { $group: { _id: '$roomTypeId', activeRooms: { $sum: 1 } } },
      ]),
      Booking.aggregate([
        {
          $match: {
            ...resortFilter,
            status: { $ne: 'cancelled' },
            checkIn: { $gte: windowStart, $lt: windowEndExclusive },
    const prevStart = new Date(windowStart);
    prevStart.setUTCDate(prevStart.getUTCDate() - diffDays);

    const matchBase: Record<string, unknown> = {
      status: { $ne: 'cancelled' },
    };
    if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
      matchBase.resortId = new mongoose.Types.ObjectId(resortId);
    }

    const [currentAgg, previousAgg] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            ...matchBase,
            createdAt: { $gte: windowStart, $lt: windowEndExclusive },
          },
        },
        {
          $group: {
            _id: '$roomTypeId',
            totalRevenue: { $sum: '$pricingBreakdown.totalAmount' },
            roomRevenue: { $sum: '$pricingBreakdown.roomSubtotal' },
            nightsSold: { $sum: '$nights' },
            bookingsCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const roomCountMap = new Map<string, number>(
      roomAgg.map((r) => [String(r._id), r.activeRooms as number])
    );
    const bookingMap = new Map(
      bookingAgg.map((b) => [
        String(b._id),
        {
          totalRevenue: (b.totalRevenue as number) || 0,
          roomRevenue: (b.roomRevenue as number) || 0,
          nightsSold: (b.nightsSold as number) || 0,
          bookingsCount: (b.bookingsCount as number) || 0,
        },
      ])
    );

    const performance = roomTypes.map((rt) => {
      const rtId = rt._id.toString();
      const activeRooms = roomCountMap.get(rtId) ?? 0;
      const stats = bookingMap.get(rtId) ?? {
        totalRevenue: 0,
        roomRevenue: 0,
        nightsSold: 0,
        bookingsCount: 0,
      };
      const availableRoomNights = activeRooms * diffDays;
      const occupancyPercentage =
        availableRoomNights > 0
          ? Math.min(100, Math.round((stats.nightsSold / availableRoomNights) * 1000) / 10)
          : 0;
      const adr =
        stats.nightsSold > 0
          ? Math.round((stats.roomRevenue / stats.nightsSold) * 100) / 100
          : 0;

      return {
        roomTypeId: rtId,
        name: rt.name,
        category: rt.category,
        activeRooms,
        nightsSold: stats.nightsSold,
        bookingsCount: stats.bookingsCount,
        occupancyPercentage,
        adr,
        totalRevenue: Math.round(stats.totalRevenue * 100) / 100,
      };
    });
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
            reservations: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Booking.aggregate([
        {
          $match: {
            ...matchBase,
            createdAt: { $gte: prevStart, $lt: windowStart },
          },
        },
        {
          $group: {
            _id: null,
            reservations: { $sum: 1 },
          },
        },
      ]),
    ]);

    const daily = currentAgg.map((d) => ({
      date: d._id as string,
      reservations: d.reservations as number,
    }));

    const currentTotal = daily.reduce((sum, d) => sum + d.reservations, 0);
    const previousTotal = (previousAgg[0]?.reservations as number | undefined) ?? 0;
    const paceDelta = currentTotal - previousTotal;
    const paceChangePercentage =
      previousTotal > 0 ? Math.round((paceDelta / previousTotal) * 1000) / 10 : null;

    res.json({
      startDate: startStr,
      endDate: endStr,
      windowDays: diffDays,
      roomTypes: performance,
      previousStartDate: prevStart.toISOString().slice(0, 10),
      previousEndDate: new Date(windowStart.getTime() - 86400000).toISOString().slice(0, 10),
      windowDays: diffDays,
      pickupRule:
        'Unique non-cancelled reservations grouped by creation date (createdAt UTC).',
      currentTotal,
      previousTotal,
      paceDelta,
      paceChangePercentage,
      daily,
    });
  })
);

router.get(
  '/cancellation-analytics',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view cancellation analytics for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date();
    defaultStart.setUTCDate(defaultStart.getUTCDate() - 29);
    const startStr = (req.query.startDate as string | undefined) || defaultStart.toISOString().slice(0, 10);
    const endStr = (req.query.endDate as string | undefined) || todayStr;

    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (windowStart > windowEndInclusive) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    const diffDays = Math.round((windowEndInclusive.getTime() - windowStart.getTime()) / 86400000) + 1;
    if (diffDays > 366) {
      throw new AppError(400, 'Date range cannot exceed 366 days.');
    }

    const windowEndExclusive = new Date(windowEndInclusive);
    windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);

    const matchBase: Record<string, unknown> = {
      checkIn: { $gte: windowStart, $lt: windowEndExclusive },
    };
    if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
      matchBase.resortId = new mongoose.Types.ObjectId(resortId);
    }

    const [roomTypes, byTypeAgg, dailyAgg] = await Promise.all([
      RoomType.find(resortId ? { resortId } : {}).select('name category').lean(),
      Booking.aggregate([
        { $match: matchBase },
        {
          $group: {
            _id: '$roomTypeId',
            totalBookings: { $sum: 1 },
            cancelledCount: {
              $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
            },
            noShowCount: {
              $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] },
            },
          },
        },
      ]),
      Booking.aggregate([
        { $match: matchBase },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$checkIn', timezone: 'UTC' } },
            totalBookings: { $sum: 1 },
            cancelledCount: {
              $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
            },
            noShowCount: {
              $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const rtMap = new Map(roomTypes.map((rt) => [rt._id.toString(), rt]));

    let totalBookings = 0;
    let cancelledCount = 0;
    let noShowCount = 0;

    const byRoomType = byTypeAgg.map((row) => {
      const total = (row.totalBookings as number) || 0;
      const cancelled = (row.cancelledCount as number) || 0;
      const noShow = (row.noShowCount as number) || 0;
      totalBookings += total;
      cancelledCount += cancelled;
      noShowCount += noShow;

      const rt = rtMap.get(String(row._id));
      return {
        roomTypeId: String(row._id),
        name: rt?.name || 'Unknown Category',
        category: rt?.category || 'suite',
        totalBookings: total,
        cancelledCount: cancelled,
        noShowCount: noShow,
        cancellationRate: total > 0 ? Math.round((cancelled / total) * 1000) / 10 : 0,
        noShowRate: total > 0 ? Math.round((noShow / total) * 1000) / 10 : 0,
      };
    });

    const cancellationRate =
      totalBookings > 0 ? Math.round((cancelledCount / totalBookings) * 1000) / 10 : 0;
    const noShowRate =
      totalBookings > 0 ? Math.round((noShowCount / totalBookings) * 1000) / 10 : 0;

    const daily = dailyAgg.map((d) => ({
      date: d._id as string,
      totalBookings: (d.totalBookings as number) || 0,
      cancelledCount: (d.cancelledCount as number) || 0,
      noShowCount: (d.noShowCount as number) || 0,
    }));

    res.json({
      startDate: startStr,
      endDate: endStr,
      dateBasis: 'Scheduled stay checkIn date (UTC)',
      denominatorRule: 'All unique bookings with checkIn in the selected date range.',
      totalBookings,
      cancelledCount,
      noShowCount,
      cancellationRate,
      noShowRate,
      byRoomType,
      daily,
    });
  })
);

router.get(
  '/pricing-conflicts',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only analyze pricing conflicts for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    const filter: Record<string, unknown> = {};
    if (resortId) filter.resortId = resortId;

    const statusFilter = (req.query.status as string | undefined) || 'all';
    const roomTypeFilter = req.query.roomTypeId as string | undefined;
    const startStr = req.query.startDate as string | undefined;
    const endStr = req.query.endDate as string | undefined;

    if (startStr && endStr) {
      const s = new Date(`${startStr}T00:00:00.000Z`);
      const e = new Date(`${endStr}T00:00:00.000Z`);
      if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || s > e) {
        throw new AppError(400, 'Invalid date range.');
      }
      filter.startDate = { $lte: e };
      filter.endDate = { $gte: s };
    }

    const rules = await PricingRule.find(filter)
      .populate('roomTypeId', 'name')
      .sort({ startDate: 1 })
      .lean();

    const now = new Date();
    const filteredRules = rules.filter((r) => {
      if (roomTypeFilter && r.roomTypeId) {
        const rtId = typeof r.roomTypeId === 'object' && '_id' in r.roomTypeId
          ? String(r.roomTypeId._id)
          : String(r.roomTypeId);
        if (rtId !== roomTypeFilter) return false;
      }
      if (statusFilter === 'active') return r.active && new Date(r.endDate) >= now;
      if (statusFilter === 'paused') return !r.active;
      if (statusFilter === 'expired') return new Date(r.endDate) < now;
      return true;
    });

    const conflicts: Array<{
      ruleA: { id: string; title: string; scope: string; startDate: string; endDate: string; active: boolean; multiplier: number; fixedAdjustment: number };
      ruleB: { id: string; title: string; scope: string; startDate: string; endDate: string; active: boolean; multiplier: number; fixedAdjustment: number };
      severity: 'high' | 'medium' | 'low';
      reason: string;
      precedenceNote: string;
    }> = [];

    for (let i = 0; i < filteredRules.length; i++) {
      for (let j = i + 1; j < filteredRules.length; j++) {
        const a = filteredRules[i];
        const b = filteredRules[j];
        const aStart = new Date(a.startDate);
        const aEnd = new Date(a.endDate);
        const bStart = new Date(b.startDate);
        const bEnd = new Date(b.endDate);

        if (aStart > bEnd || bStart > aEnd) continue;

        const aRt = a.roomTypeId ? String((a.roomTypeId as { _id?: unknown })._id ?? a.roomTypeId) : null;
        const bRt = b.roomTypeId ? String((b.roomTypeId as { _id?: unknown })._id ?? b.roomTypeId) : null;
        if (aRt && bRt && aRt !== bRt) continue;

        const bothExpired = aEnd < now && bEnd < now;
        const bothActive = a.active && b.active && !bothExpired;
        const severity: 'high' | 'medium' | 'low' = bothActive
          ? 'high'
          : bothExpired
          ? 'low'
          : 'medium';

        const overlapStart = new Date(Math.max(aStart.getTime(), bStart.getTime())).toISOString().slice(0, 10);
        const overlapEnd = new Date(Math.min(aEnd.getTime(), bEnd.getTime())).toISOString().slice(0, 10);
        const scopeDesc = !aRt || !bRt ? 'resort-wide vs. category scope' : 'same room category';

        conflicts.push({
          ruleA: {
            id: a._id.toString(),
            title: a.title,
            scope: aRt ? ((a.roomTypeId as { name?: string })?.name || 'Category') : 'All Categories',
            startDate: aStart.toISOString().slice(0, 10),
            endDate: aEnd.toISOString().slice(0, 10),
            active: a.active,
            multiplier: a.multiplier,
            fixedAdjustment: a.fixedAdjustment,
          },
          ruleB: {
            id: b._id.toString(),
            title: b.title,
            scope: bRt ? ((b.roomTypeId as { name?: string })?.name || 'Category') : 'All Categories',
            startDate: bStart.toISOString().slice(0, 10),
            endDate: bEnd.toISOString().slice(0, 10),
            active: b.active,
            multiplier: b.multiplier,
            fixedAdjustment: b.fixedAdjustment,
          },
          severity,
          reason: `Overlapping dates (${overlapStart} to ${overlapEnd}) on ${scopeDesc}.`,
          precedenceNote: 'Active rules matching the stay date and room type apply in rule order.',
        });
      }
    }

    res.json({
      totalRulesAnalyzed: filteredRules.length,
      conflicts,
    });
  })
);

const simulatePricingSchema = z.object({
  roomTypeId: z.string().min(1),
  checkIn: z.string().min(1),
  checkOut: z.string().min(1),
  proposedRule: z.object({
    title: z.string().trim().min(1).max(100).default('Proposed Rule'),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    multiplier: z.number().min(0.3).max(5.0),
    fixedAdjustment: z.number().default(0),
  }),
});

router.post(
  '/pricing-simulate',
  validateBody(simulatePricingSchema),
  asyncHandler(async (req, res) => {
    const roomType = await RoomType.findById(req.body.roomTypeId).lean();
    if (!roomType) throw new AppError(404, 'Room category not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || roomType.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only simulate pricing for your assigned resort');
    }

    const checkIn = new Date(`${req.body.checkIn}T00:00:00.000Z`);
    const checkOut = new Date(`${req.body.checkOut}T00:00:00.000Z`);
    const propStart = new Date(`${req.body.proposedRule.startDate}T00:00:00.000Z`);
    const propEnd = new Date(`${req.body.proposedRule.endDate}T00:00:00.000Z`);

    if (
      Number.isNaN(checkIn.getTime()) ||
      Number.isNaN(checkOut.getTime()) ||
      Number.isNaN(propStart.getTime()) ||
      Number.isNaN(propEnd.getTime())
    ) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (checkIn >= checkOut) {
      throw new AppError(400, 'checkOut must be after checkIn.');
    }
    if (propStart > propEnd) {
      throw new AppError(400, 'Proposed rule startDate must be before or equal to endDate.');
    }

    const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / 86400000);
    if (nights > 60) {
      throw new AppError(400, 'Simulation window cannot exceed 60 nights.');
    }

    const activeRules = await PricingRule.find({
      resortId: roomType.resortId,
      active: true,
      $or: [{ roomTypeId: null }, { roomTypeId: roomType._id }],
    }).lean();

    const perNight: Array<{
      date: string;
      existingPrice: number;
      proposedPrice: number;
      difference: number;
    }> = [];

    let existingTotal = 0;
    let proposedTotal = 0;

    for (let i = 0; i < nights; i++) {
      const night = new Date(checkIn);
      night.setUTCDate(night.getUTCDate() + i);
      const dateStr = night.toISOString().slice(0, 10);

      let existingPrice = roomType.basePrice;
      for (const r of activeRules) {
        if (night >= new Date(r.startDate) && night <= new Date(r.endDate)) {
          existingPrice = existingPrice * r.multiplier + r.fixedAdjustment;
        }
      }
      existingPrice = Math.max(1, Math.round(existingPrice * 100) / 100);

      let proposedPrice = existingPrice;
      if (night >= propStart && night <= propEnd) {
        proposedPrice = Math.max(
          1,
          Math.round((existingPrice * req.body.proposedRule.multiplier + req.body.proposedRule.fixedAdjustment) * 100) / 100
        );
      }

      existingTotal += existingPrice;
      proposedTotal += proposedPrice;

      perNight.push({
        date: dateStr,
        existingPrice,
        proposedPrice,
        difference: Math.round((proposedPrice - existingPrice) * 100) / 100,
      });
    }

    existingTotal = Math.round(existingTotal * 100) / 100;
    proposedTotal = Math.round(proposedTotal * 100) / 100;
    const difference = Math.round((proposedTotal - existingTotal) * 100) / 100;
    const percentageDifference =
      existingTotal > 0 ? Math.round((difference / existingTotal) * 1000) / 10 : 0;

    res.json({
      isSimulation: true,
      roomTypeName: roomType.name,
      nights,
      existingTotal,
      proposedTotal,
      difference,
      percentageDifference,
      perNight,
    });
  })
);

export default router;
