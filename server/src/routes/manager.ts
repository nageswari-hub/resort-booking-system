Resolved `server/src/routes/manager.ts` (`feat/manager-ticket-workload-report` + `main` routes all preserved; replace entire file):

```ts
import { Router } from 'express';
import { ServiceRequest } from '../models/ServiceRequest.js';
import mongoose from 'mongoose';
import { OccupancyThreshold } from '../models/OccupancyThreshold.js';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { Room } from '../models/Room.js';
import { Booking } from '../models/Booking.js';
import { RateTemplate } from '../models/RateTemplate.js';
import { ResortEvent } from '../models/ResortEvent.js';
import { PricingRule } from '../models/PricingRule.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { getScopedResortId, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { getResortAnalytics } from '../services/analytics.js';
import { recordAudit } from '../services/audit.js';
import { accessibilityFeaturesSchema } from '../config/accessibility.js';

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
  accessibilityFeatures: accessibilityFeaturesSchema,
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
  accessibilityFeatures: accessibilityFeaturesSchema,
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
      accessibilityFeatures: req.body.accessibilityFeatures ?? [],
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

    const nextStatus = req.body.housekeepingStatus;
    if (nextStatus && nextStatus !== existing.housekeepingStatus) {
      if (['dirty', 'cleaning'].includes(existing.housekeepingStatus) && nextStatus === 'available') {
        throw new AppError(409, 'Complete the cleaning checklist in the staff dashboard first.');
      }
      req.body.cleaningChecklist = [];
    }
    if (req.body.isActive === false || (req.body.housekeepingStatus && !['dirty', 'cleaning'].includes(req.body.housekeepingStatus))) {
      req.body.assignedTo = null;
    }
    const room = await Room.findOneAndUpdate({ _id: existing._id, housekeepingStatus: existing.housekeepingStatus }, req.body, {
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
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view room-type performance for your assigned resort');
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

    res.json({
      startDate: startStr,
      endDate: endStr,
      windowDays: diffDays,
      roomTypes: performance,
    });
  })
);

router.get(
  '/booking-pickup-pace',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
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
  '/lead-time-report',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view lead-time reports for your assigned resort');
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

    const matchStage: Record<string, unknown> = {
      status: { $ne: 'cancelled' },
      checkIn: { $gte: windowStart, $lt: windowEndExclusive },
    };
    if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
      matchStage.resortId = new mongoose.Types.ObjectId(resortId);
    }

    const bookings = await Booking.aggregate([
      { $match: matchStage },
      {
        $project: {
          leadDays: {
            $max: [
              0,
              {
                $dateDiff: {
                  startDate: { $dateTrunc: { date: '$createdAt', unit: 'day', timezone: 'UTC' } },
                  endDate: { $dateTrunc: { date: '$checkIn', unit: 'day', timezone: 'UTC' } },
                  unit: 'day',
                },
              },
            ],
          },
        },
      },
    ]);

    const defs = [
      { key: 'same_day', label: 'Same day (0d)', min: 0, max: 0 },
      { key: '1_3', label: '1–3 days', min: 1, max: 3 },
      { key: '4_7', label: '4–7 days', min: 4, max: 7 },
      { key: '8_14', label: '8–14 days', min: 8, max: 14 },
      { key: '15_30', label: '15–30 days', min: 15, max: 30 },
      { key: '30_plus', label: '30+ days', min: 31, max: Number.POSITIVE_INFINITY },
    ];

    const counts = new Map<string, number>(defs.map((d) => [d.key, 0]));
    let totalLeadDays = 0;

    for (const b of bookings) {
      const days = Number(b.leadDays ?? 0);
      totalLeadDays += days;
      const seg = defs.find((d) => days >= d.min && days <= d.max) ?? defs[defs.length - 1];
      counts.set(seg.key, (counts.get(seg.key) ?? 0) + 1);
    }

    const totalBookings = bookings.length;
    const averageLeadDays =
      totalBookings > 0 ? Math.round((totalLeadDays / totalBookings) * 10) / 10 : 0;

    const segments = defs.map((d) => {
      const count = counts.get(d.key) ?? 0;
      const percentage = totalBookings > 0 ? Math.round((count / totalBookings) * 1000) / 10 : 0;
      return {
        key: d.key,
        label: d.label,
        count,
        percentage,
      };
    });

    res.json({
      startDate: startStr,
      endDate: endStr,
      leadTimeRule:
        'Non-cancelled bookings with checkIn in range; lead time = UTC day difference between createdAt and checkIn.',
      totalBookings,
      averageLeadDays,
      segments,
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
  '/pricing-schedule',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view pricing schedules for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    const filter: Record<string, unknown> = {};
    if (resortId) filter.resortId = resortId;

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

    const todayStart = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    const statusFilter = (req.query.status as string | undefined) || 'all';
    const roomTypeFilter = req.query.roomTypeId as string | undefined;

    const mapped = rules
      .map((r) => {
        const s = new Date(r.startDate);
        const e = new Date(r.endDate);
        const rtId = r.roomTypeId
          ? String((r.roomTypeId as { _id?: unknown })._id ?? r.roomTypeId)
          : null;
        const roomTypeName = r.roomTypeId
          ? ((r.roomTypeId as { name?: string }).name || 'Category')
          : 'All Categories';

        let scheduleStatus: 'active' | 'upcoming' | 'paused' | 'expired';
        if (!r.active) scheduleStatus = 'paused';
        else if (e < todayStart) scheduleStatus = 'expired';
        else if (s > todayStart) scheduleStatus = 'upcoming';
        else scheduleStatus = 'active';

        return {
          id: r._id.toString(),
          title: r.title,
          roomTypeId: rtId,
          roomTypeName,
          startDate: s.toISOString().slice(0, 10),
          endDate: e.toISOString().slice(0, 10),
          multiplier: r.multiplier,
          fixedAdjustment: r.fixedAdjustment,
          active: r.active,
          scheduleStatus,
        };
      })
      .filter((r) => {
        if (roomTypeFilter && r.roomTypeId && r.roomTypeId !== roomTypeFilter) return false;
        if (statusFilter !== 'all' && r.scheduleStatus !== statusFilter) return false;
        return true;
      });

    res.json({ rules: mapped });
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

router.get(
  '/low-inventory',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view low-inventory alerts for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    if (!resortId) {
      return res.json({ startDate: '', endDate: '', threshold: 2, alerts: [] });
    }

    const threshold = Number(req.query.threshold ?? 2);
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100) {
      throw new AppError(400, 'threshold must be an integer between 0 and 100');
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultEnd = new Date();
    defaultEnd.setUTCDate(defaultEnd.getUTCDate() + 6);
    const startStr = (req.query.startDate as string | undefined) || todayStr;
    const endStr = (req.query.endDate as string | undefined) || defaultEnd.toISOString().slice(0, 10);

    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (windowStart > windowEndInclusive) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    const diffDays = Math.round((windowEndInclusive.getTime() - windowStart.getTime()) / 86400000) + 1;
    if (diffDays > 31) {
      throw new AppError(400, 'Date range cannot exceed 31 days.');
    }

    const windowEndExclusive = new Date(windowEndInclusive);
    windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);

    const roomTypeFilter = req.query.roomTypeId as string | undefined;
    const rtQuery: Record<string, unknown> = { resortId };
    if (roomTypeFilter) rtQuery._id = roomTypeFilter;

    const [roomTypes, rooms, bookings] = await Promise.all([
      RoomType.find(rtQuery).select('name category').lean(),
      Room.find({ resortId }).select('roomTypeId isActive housekeepingStatus').lean(),
      Booking.find({
        resortId,
        status: { $in: ['pending', 'confirmed', 'checked_in'] },
        checkIn: { $lt: windowEndExclusive },
        checkOut: { $gt: windowStart },
      })
        .select('roomTypeId checkIn checkOut')
        .lean(),
    ]);

    const alerts: Array<{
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
    }> = [];

    for (const rt of roomTypes) {
      const rtId = rt._id.toString();
      const rtRooms = rooms.filter((r) => r.roomTypeId.toString() === rtId);
      const totalRooms = rtRooms.length;
      const activeRooms = rtRooms.filter((r) => r.isActive !== false).length;
      const blockedRooms = rtRooms.filter(
        (r) => r.isActive === false || r.housekeepingStatus === 'maintenance'
      ).length;
      const sellableRooms = Math.max(0, totalRooms - blockedRooms);
      const rtBookings = bookings.filter((b) => b.roomTypeId.toString() === rtId);

      for (let i = 0; i < diffDays; i++) {
        const dayStart = new Date(windowStart);
        dayStart.setUTCDate(dayStart.getUTCDate() + i);
        const dayEnd = new Date(dayStart);
        dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

        const bookedRooms = rtBookings.filter(
          (b) => new Date(b.checkIn) < dayEnd && new Date(b.checkOut) > dayStart
        ).length;
        const availableRooms = Math.max(0, sellableRooms - bookedRooms);

        if (availableRooms <= threshold) {
          alerts.push({
            roomTypeId: rtId,
            roomTypeName: rt.name,
            date: dayStart.toISOString().slice(0, 10),
            totalRooms,
            activeRooms,
            sellableRooms,
            bookedRooms,
            blockedRooms,
            availableRooms,
            severity: availableRooms === 0 ? 'critical' : 'low',
          });
        }
      }
    }

    res.json({
      startDate: startStr,
      endDate: endStr,
      threshold,
      alerts,
    });
  })
);

const bulkImportSchema = z.object({
  resortId: z.string().min(1).optional(),
  csvContent: z.string().min(1).max(1024 * 1024),
  confirm: z.boolean().default(false),
});

router.post(
  '/rooms/bulk-import',
  validateBody(bulkImportSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin && !assignedResortId) {
      throw new AppError(403, 'No resort assigned to this manager account');
    }
    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) {
      throw new AppError(400, 'resortId is required');
    }

    const lines = req.body.csvContent
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      throw new AppError(400, 'CSV must include a header row and at least one data row.');
    }
    if (lines.length - 1 > 500) {
      throw new AppError(400, 'Bulk import is limited to 500 rooms per upload.');
    }

    const [roomTypes, existingRooms] = await Promise.all([
      RoomType.find({ resortId: targetResortId }).select('_id name').lean(),
      Room.find({ resortId: targetResortId }).select('roomNumber').lean(),
    ]);

    const existingSet = new Set(existingRooms.map((r) => r.roomNumber.trim().toLowerCase()));
    const seenInCsv = new Set<string>();

    const parsedRows = lines.slice(1).map((line: string, idx: number) => {
      const cols = line.split(',').map((c: string) => c.trim());
      const roomNumber = cols[0] || '';
      const floorRaw = cols[1] || '';
      const roomTypeRef = cols[2] || '';
      const floor = Number(floorRaw);

      const errors: string[] = [];
      if (!roomNumber || roomNumber.length > 20) {
        errors.push('Room number must be 1–20 characters.');
      } else {
        const key = roomNumber.toLowerCase();
        if (seenInCsv.has(key)) errors.push('Duplicate room number in CSV.');
        else if (existingSet.has(key)) errors.push('Room number already exists in resort.');
        seenInCsv.add(key);
      }

      if (!Number.isInteger(floor) || floor < 1 || floor > 50) {
        errors.push('Floor must be an integer between 1 and 50.');
      }

      const matchedRt = roomTypes.find(
        (rt) =>
          rt._id.toString() === roomTypeRef ||
          rt.name.trim().toLowerCase() === roomTypeRef.toLowerCase()
      );
      if (!matchedRt) {
        errors.push(`Unknown room category "${roomTypeRef}" for this resort.`);
      }

      return {
        rowNumber: idx + 2,
        roomNumber,
        floor: Number.isInteger(floor) ? floor : null,
        roomTypeId: matchedRt?._id.toString() ?? null,
        roomTypeName: matchedRt?.name ?? roomTypeRef,
        valid: errors.length === 0,
        error: errors.join(' '),
      };
    });

    const validRows = parsedRows.filter((r: { valid: boolean }) => r.valid);
    const invalidCount = parsedRows.length - validRows.length;

    if (!req.body.confirm || invalidCount > 0) {
      return res.json({
        preview: true,
        totalRows: parsedRows.length,
        validCount: validRows.length,
        invalidCount,
        rows: parsedRows,
      });
    }

    const docs = validRows.map((r: { roomTypeId: string | null; roomNumber: string; floor: number | null }) => ({
      resortId: targetResortId,
      roomTypeId: r.roomTypeId,
      roomNumber: r.roomNumber,
      floor: r.floor ?? 1,
      housekeepingStatus: 'available',
      isActive: true,
    }));

    const inserted = await Room.insertMany(docs);

    await recordAudit({
      req,
      action: 'ROOMS_BULK_IMPORTED',
      entityType: 'Room',
      entityId: targetResortId,
      details: `Bulk imported ${inserted.length} rooms`,
    });

    res.status(201).json({
      preview: false,
      importedCount: inserted.length,
    });
  })
);

router.get(
  '/room-qr-labels',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view QR labels for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    if (!resortId) {
      return res.json({ labels: [] });
    }

    const rooms = await Room.find({ resortId, isActive: { $ne: false } })
      .populate('roomTypeId', 'name')
      .sort({ roomNumber: 1 })
      .lean();

    const labels = rooms.map((r) => {
      const idStr = r._id.toString();
      const rtName =
        r.roomTypeId && typeof r.roomTypeId === 'object' && 'name' in r.roomTypeId
          ? String((r.roomTypeId as { name: string }).name)
          : 'Category';
      return {
        roomId: idStr,
        lookupCode: `AUR-${idStr.slice(-8).toUpperCase()}`,
        qrPayload: `aurelia:room:${idStr}`,
        roomNumber: r.roomNumber,
        floor: r.floor,
        roomTypeName: rtName,
      };
    });

    res.json({ labels });
  })
);

const bulkEditSchema = z.object({
  resortId: z.string().min(1).optional(),
  roomIds: z.array(z.string().min(1)).min(1).max(200),
  updates: z.object({
    floor: z.number().int().min(1).max(50).optional(),
    roomTypeId: z.string().min(1).optional(),
    housekeepingStatus: z
      .enum(['available', 'occupied', 'dirty', 'cleaning', 'maintenance'])
      .optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
  }),
  confirm: z.boolean().default(false),
});

router.patch(
  '/rooms/bulk-edit',
  validateBody(bulkEditSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin && !assignedResortId) {
      throw new AppError(403, 'No resort assigned to this manager account');
    }
    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) {
      throw new AppError(400, 'resortId is required');
    }

    const { roomIds, updates, confirm } = req.body;
    if (Object.keys(updates).length === 0) {
      throw new AppError(400, 'At least one update field is required.');
    }

    if (updates.roomTypeId) {
      const rt = await RoomType.findOne({ _id: updates.roomTypeId, resortId: targetResortId })
        .select('_id active')
        .lean();
      if (!rt) throw new AppError(400, 'Selected room category does not belong to this resort.');
      if (rt.active === false) {
        throw new AppError(400, 'Cannot assign rooms to an inactive room category.');
      }
    }

    const rooms = await Room.find({ _id: { $in: roomIds }, resortId: targetResortId }).lean();
    if (rooms.length !== roomIds.length) {
      throw new AppError(403, 'One or more selected rooms do not belong to your resort.');
    }

    const activeBookings = await Booking.find({
      assignedRoomId: { $in: roomIds },
      $or: [{ status: 'checked_in' }, { status: 'confirmed', checkOut: { $gte: new Date() } }],
    })
      .select('assignedRoomId bookingCode status')
      .lean();

    const bookingsByRoom = new Map<string, string[]>();
    for (const b of activeBookings) {
      const rid = String(b.assignedRoomId);
      const list = bookingsByRoom.get(rid) ?? [];
      list.push(b.bookingCode);
      bookingsByRoom.set(rid, list);
    }

    const unsafeChange =
      updates.roomTypeId !== undefined ||
      updates.isActive === false ||
      updates.housekeepingStatus === 'maintenance';

    const items = rooms.map((room) => {
      const rid = room._id.toString();
      const affected = bookingsByRoom.get(rid) ?? [];
      const blocked = unsafeChange && affected.length > 0;
      return {
        roomId: rid,
        roomNumber: room.roomNumber,
        canUpdate: !blocked,
        affectedBookings: affected,
        reason: blocked
          ? `Conflicts with active/upcoming booking(s): ${affected.join(', ')}`
          : undefined,
      };
    });

    if (!confirm) {
      return res.json({
        preview: true,
        totalSelected: items.length,
        eligibleCount: items.filter((i) => i.canUpdate).length,
        conflictCount: items.filter((i) => !i.canUpdate).length,
        items,
      });
    }

    const eligibleIds = items.filter((i) => i.canUpdate).map((i) => i.roomId);
    if (eligibleIds.length > 0) {
      await Room.updateMany({ _id: { $in: eligibleIds }, resortId: targetResortId }, { $set: updates });
      await Promise.all(
        eligibleIds.map((rid) =>
          recordAudit({
            req,
            action: 'ROOM_BULK_UPDATED',
            entityType: 'Room',
            entityId: rid,
            details: `Bulk updated fields: ${Object.keys(updates).join(', ')}`,
          })
        )
      );
    }

    res.json({
      preview: false,
      updatedCount: eligibleIds.length,
      failedCount: items.length - eligibleIds.length,
      items,
    });
  })
);

router.get(
  '/maintenance-calendar',
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin && !assignedResortId) {
      throw new AppError(403, 'No resort assigned to this manager account');
    }
    const resortId = isAdmin ? (req.query.resortId as string | undefined) : assignedResortId;
    if (!resortId) {
      return res.json({ startDate: '', endDate: '', maintenanceRooms: [], dailyCapacity: [] });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const defaultEnd = new Date();
    defaultEnd.setUTCDate(defaultEnd.getUTCDate() + 13);
    const startStr = (req.query.startDate as string | undefined) || todayStr;
    const endStr = (req.query.endDate as string | undefined) || defaultEnd.toISOString().slice(0, 10);

    const windowStart = new Date(`${startStr}T00:00:00.000Z`);
    const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
    if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (windowStart > windowEndInclusive) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }
    const diffDays = Math.round((windowEndInclusive.getTime() - windowStart.getTime()) / 86400000) + 1;
    if (diffDays > 62) {
      throw new AppError(400, 'Date range cannot exceed 62 days.');
    }

    const windowEndExclusive = new Date(windowEndInclusive);
    windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);

    const roomTypeFilter = req.query.roomTypeId as string | undefined;
    const roomQuery: Record<string, unknown> = { resortId };
    if (roomTypeFilter) roomQuery.roomTypeId = roomTypeFilter;

    const [rooms, bookings] = await Promise.all([
      Room.find(roomQuery).populate('roomTypeId', 'name').sort({ roomNumber: 1 }).lean(),
      Booking.find({
        resortId,
        status: { $in: ['pending', 'confirmed', 'checked_in'] },
        checkIn: { $lt: windowEndExclusive },
        checkOut: { $gt: windowStart },
      })
        .select('roomTypeId assignedRoomId checkIn checkOut bookingCode')
        .lean(),
    ]);

    const maintenanceRooms = rooms
      .filter((r) => r.housekeepingStatus === 'maintenance' || r.isActive === false)
      .map((r) => {
        const rid = r._id.toString();
        const rtName =
          r.roomTypeId && typeof r.roomTypeId === 'object' && 'name' in r.roomTypeId
            ? String((r.roomTypeId as { name: string }).name)
            : 'Category';
        const overlappingBookings = bookings
          .filter((b) => b.assignedRoomId && b.assignedRoomId.toString() === rid)
          .map((b) => b.bookingCode);
        return {
          roomId: rid,
          roomNumber: r.roomNumber,
          floor: r.floor,
          roomTypeName: rtName,
          status: r.housekeepingStatus,
          isActive: r.isActive !== false,
          notes: r.notes || '',
          hasBookingConflict: overlappingBookings.length > 0,
          overlappingBookings,
        };
      });

    const totalRooms = rooms.length;
    const maintenanceBlockedRooms = maintenanceRooms.length;
    const sellableRooms = Math.max(0, totalRooms - maintenanceBlockedRooms);

    const dailyCapacity = [];
    for (let i = 0; i < diffDays; i++) {
      const dayStart = new Date(windowStart);
      dayStart.setUTCDate(dayStart.getUTCDate() + i);
      const dayEnd = new Date(dayStart);
      dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

      const bookedRooms = bookings.filter(
        (b) => new Date(b.checkIn) < dayEnd && new Date(b.checkOut) > dayStart
      ).length;
      const availableRooms = Math.max(0, sellableRooms - bookedRooms);

      dailyCapacity.push({
        date: dayStart.toISOString().slice(0, 10),
        totalRooms,
        availableRooms,
        bookedRooms,
        maintenanceBlockedRooms,
      });
    }

    res.json({
      startDate: startStr,
      endDate: endStr,
      maintenanceRooms,
      dailyCapacity,
    });
  })
);

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(med * 10) / 10;
}

router.get(
  '/ticket-workload',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view ticket workload for your assigned resort');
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

    const filter: Record<string, unknown> = {
      createdAt: { $gte: windowStart, $lt: windowEndExclusive },
    };
    if (resortId) filter.resortId = resortId;

    const tickets = await ServiceRequest.find(filter)
      .select('priority status createdAt updatedAt')
      .lean();

    const priorityMap = new Map<string, { count: number; hours: number[] }>();
    const statusMap = new Map<string, number>();
    const dailyMap = new Map<string, number>();
    const allHours: number[] = [];

    for (const t of tickets) {
      const prio = (t as { priority?: string }).priority || 'medium';
      const st = t.status || 'open';
      const dayKey = new Date(t.createdAt).toISOString().slice(0, 10);

      statusMap.set(st, (statusMap.get(st) ?? 0) + 1);
      dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + 1);

      const entry = priorityMap.get(prio) ?? { count: 0, hours: [] };
      entry.count += 1;

      if ((st === 'completed' || st === 'resolved') && t.updatedAt && t.createdAt) {
        const hrs = Math.max(0, (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / 3600000);
        entry.hours.push(hrs);
        allHours.push(hrs);
      }
      priorityMap.set(prio, entry);
    }

    const byPriority = Array.from(priorityMap.entries()).map(([priority, info]) => {
      const avg = info.hours.length
        ? Math.round((info.hours.reduce((a, b) => a + b, 0) / info.hours.length) * 10) / 10
        : 0;
      return {
        priority,
        count: info.count,
        resolvedCount: info.hours.length,
        avgCompletionHours: avg,
        medianCompletionHours: computeMedian(info.hours),
      };
    });

    const byStatus = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));
    const daily = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    const overallAvgCompletionHours = allHours.length
      ? Math.round((allHours.reduce((a, b) => a + b, 0) / allHours.length) * 10) / 10
      : 0;

    res.json({
      startDate: startStr,
      endDate: endStr,
      workloadRule: 'Unique tickets grouped by createdAt (UTC); completion = updatedAt - createdAt for completed/resolved tickets.',
      totalTickets: tickets.length,
      overallAvgCompletionHours,
      overallMedianCompletionHours: computeMedian(allHours),
      byPriority,
      byStatus,
      daily,
    });
  })
);

router.get(
  '/housekeeping-metrics',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view housekeeping metrics for your assigned resort');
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

    const filter: Record<string, unknown> = {
      updatedAt: { $gte: windowStart, $lt: windowEndExclusive },
    };
    if (resortId) filter.resortId = resortId;

    const [roomTypes, rooms] = await Promise.all([
      RoomType.find(resortId ? { resortId } : {}).select('name').lean(),
      Room.find(filter).select('roomTypeId housekeepingStatus createdAt updatedAt').lean(),
    ]);

    const rtMap = new Map(roomTypes.map((rt) => [rt._id.toString(), rt.name]));
    const byTypeMap = new Map<string, { cleaned: number; inspected: number; incomplete: number }>();
    const dailyMap = new Map<string, number>();

    let totalCleaned = 0;
    let totalInspected = 0;
    let incompleteRecords = 0;
    const cleanMinutes: number[] = [];
    const inspectMinutes: number[] = [];

    for (const r of rooms) {
      const rtId = r.roomTypeId.toString();
      const entry = byTypeMap.get(rtId) ?? { cleaned: 0, inspected: 0, incomplete: 0 };
      const dayKey = new Date(r.updatedAt).toISOString().slice(0, 10);
      const mins =
        r.updatedAt && r.createdAt && new Date(r.updatedAt) >= new Date(r.createdAt)
          ? (new Date(r.updatedAt).getTime() - new Date(r.createdAt).getTime()) / 60000
          : null;

      if (r.housekeepingStatus === 'available') {
        totalCleaned += 1;
        totalInspected += 1;
        entry.cleaned += 1;
        entry.inspected += 1;
        dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + 1);
        if (mins !== null) {
          cleanMinutes.push(mins);
          inspectMinutes.push(mins);
        }
      } else if (r.housekeepingStatus === 'dirty' || r.housekeepingStatus === 'cleaning') {
        incompleteRecords += 1;
        entry.incomplete += 1;
      }

      byTypeMap.set(rtId, entry);
    }

    const avgCleaningTurnaroundMinutes = cleanMinutes.length
      ? Math.round((cleanMinutes.reduce((a, b) => a + b, 0) / cleanMinutes.length) * 10) / 10
      : 0;
    const avgInspectionTurnaroundMinutes = inspectMinutes.length
      ? Math.round((inspectMinutes.reduce((a, b) => a + b, 0) / inspectMinutes.length) * 10) / 10
      : 0;

    const byRoomType = Array.from(byTypeMap.entries()).map(([rtId, info]) => ({
      roomTypeId: rtId,
      name: rtMap.get(rtId) || 'Category',
      ...info,
    }));

    const daily = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    res.json({
      startDate: startStr,
      endDate: endStr,
      measurementRule:
        'Turnaround measured from room record creation/last reset to completion (updatedAt) for available rooms; incomplete (dirty/cleaning) rooms excluded from averages.',
      totalCleaned,
      totalInspected,
      incompleteRecords,
      avgCleaningTurnaroundMinutes,
      avgInspectionTurnaroundMinutes,
      byRoomType,
      daily,
    });
  })
);

const eventSchema = z.object({
  resortId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
});

const updateEventSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  startDate: z.string().min(1).optional(),
  endDate: z.string().min(1).optional(),
});

router.get(
  '/events',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view events for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);

    const filter: Record<string, unknown> = {};
    if (resortId) filter.resortId = resortId;

    const startStr = req.query.startDate as string | undefined;
    const endStr = req.query.endDate as string | undefined;
    if (startStr && endStr) {
      const windowStart = new Date(`${startStr}T00:00:00.000Z`);
      const windowEndInclusive = new Date(`${endStr}T00:00:00.000Z`);
      if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEndInclusive.getTime())) {
        throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
      }
      if (windowStart > windowEndInclusive) {
        throw new AppError(400, 'startDate must be before or equal to endDate.');
      }
      const windowEndExclusive = new Date(windowEndInclusive);
      windowEndExclusive.setUTCDate(windowEndExclusive.getUTCDate() + 1);
      filter.startDate = { $lt: windowEndExclusive };
      filter.endDate = { $gte: windowStart };
    }

    const events = await ResortEvent.find(filter).sort({ startDate: 1 }).lean();
    res.json({ events });
  })
);

router.post(
  '/events',
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin) {
      if (!assignedResortId) {
        throw new AppError(403, 'No resort assigned to this manager account');
      }
      if (req.body.resortId && req.body.resortId !== assignedResortId) {
        throw new AppError(403, 'You can only create events for your assigned resort');
      }
    }
    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) {
      throw new AppError(400, 'resortId is required');
    }

    const start = new Date(`${req.body.startDate}T00:00:00.000Z`);
    const end = new Date(`${req.body.endDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (start > end) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    const event = await ResortEvent.create({
      resortId: targetResortId,
      title: req.body.title,
      description: req.body.description ?? '',
      startDate: start,
      endDate: end,
      createdBy: req.user?.userId,
    });

    await recordAudit({
      req,
      action: 'RESORT_EVENT_CREATED',
      entityType: 'ResortEvent',
      entityId: event._id.toString(),
      details: `${event.title} (${req.body.startDate} to ${req.body.endDate})`,
    });

    res.status(201).json({ event });
  })
);

router.patch(
  '/events/:id',
  validateBody(updateEventSchema),
  asyncHandler(async (req, res) => {
    const existing = await ResortEvent.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Resort event not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only edit events for your assigned resort');
    }

    const nextStart = req.body.startDate
      ? new Date(`${req.body.startDate}T00:00:00.000Z`)
      : existing.startDate;
    const nextEnd = req.body.endDate
      ? new Date(`${req.body.endDate}T00:00:00.000Z`)
      : existing.endDate;
    if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
      throw new AppError(400, 'Invalid date format. Use YYYY-MM-DD.');
    }
    if (nextStart > nextEnd) {
      throw new AppError(400, 'startDate must be before or equal to endDate.');
    }

    if (req.body.title !== undefined) existing.title = req.body.title;
    if (req.body.description !== undefined) existing.description = req.body.description;
    existing.startDate = nextStart;
    existing.endDate = nextEnd;
    await existing.save();

    await recordAudit({
      req,
      action: 'RESORT_EVENT_UPDATED',
      entityType: 'ResortEvent',
      entityId: existing._id.toString(),
      details: `Updated ${existing.title}`,
    });

    res.json({ event: existing });
  })
);

router.delete(
  '/events/:id',
  asyncHandler(async (req, res) => {
    const existing = await ResortEvent.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Resort event not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only delete events for your assigned resort');
    }

    await existing.deleteOne();

    await recordAudit({
      req,
      action: 'RESORT_EVENT_DELETED',
      entityType: 'ResortEvent',
      entityId: req.params.id,
      details: `Deleted ${existing.title}`,
    });

    res.json({ success: true });
  })
);

const rateTemplateSchema = z.object({
  resortId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional(),
  multiplier: z.number().min(0.3).max(5.0),
  fixedAdjustment: z.number().default(0),
  status: z.enum(['draft', 'active', 'inactive']).optional(),
});

const updateRateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  multiplier: z.number().min(0.3).max(5.0).optional(),
  fixedAdjustment: z.number().optional(),
  status: z.enum(['draft', 'active', 'inactive']).optional(),
});

const applyTemplateSchema = z.object({
  roomTypeIds: z.array(z.string().min(1)).default([]),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  confirm: z.boolean().default(false),
});

router.get(
  '/rate-templates',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view rate templates for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    const templates = await RateTemplate.find(resortId ? { resortId } : {})
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ templates });
  })
);

router.post(
  '/rate-templates',
  validateBody(rateTemplateSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin) {
      if (!assignedResortId) throw new AppError(403, 'No resort assigned to this manager account');
      if (req.body.resortId && req.body.resortId !== assignedResortId) {
        throw new AppError(403, 'You can only create rate templates for your assigned resort');
      }
    }
    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) throw new AppError(400, 'resortId is required');

    const template = await RateTemplate.create({
      resortId: targetResortId,
      name: req.body.name,
      description: req.body.description ?? '',
      multiplier: req.body.multiplier,
      fixedAdjustment: req.body.fixedAdjustment ?? 0,
      status: req.body.status ?? 'draft',
      createdBy: req.user?.userId,
    });

    await recordAudit({
      req,
      action: 'RATE_TEMPLATE_CREATED',
      entityType: 'RateTemplate',
      entityId: template._id.toString(),
      details: `${template.name} (×${template.multiplier})`,
    });

    res.status(201).json({ template });
  })
);

router.patch(
  '/rate-templates/:id',
  validateBody(updateRateTemplateSchema),
  asyncHandler(async (req, res) => {
    const existing = await RateTemplate.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Rate template not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only edit rate templates for your assigned resort');
    }

    Object.assign(existing, req.body);
    await existing.save();

    await recordAudit({
      req,
      action: 'RATE_TEMPLATE_UPDATED',
      entityType: 'RateTemplate',
      entityId: existing._id.toString(),
      details: `Updated ${existing.name}`,
    });

    res.json({ template: existing });
  })
);

router.delete(
  '/rate-templates/:id',
  asyncHandler(async (req, res) => {
    const existing = await RateTemplate.findById(req.params.id);
    if (!existing) throw new AppError(404, 'Rate template not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || existing.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only delete rate templates for your assigned resort');
    }

    await existing.deleteOne();

    await recordAudit({
      req,
      action: 'RATE_TEMPLATE_DELETED',
      entityType: 'RateTemplate',
      entityId: req.params.id,
      details: `Deleted ${existing.name}`,
    });

    res.json({ success: true });
  })
);

router.post(
  '/rate-templates/:id/apply',
  validateBody(applyTemplateSchema),
  asyncHandler(async (req, res) => {
    const template = await RateTemplate.findById(req.params.id).lean();
    if (!template) throw new AppError(404, 'Rate template not found.');

    if (
      req.user?.role !== 'admin' &&
      (!req.user?.assignedResortId || template.resortId.toString() !== req.user.assignedResortId)
    ) {
      throw new AppError(403, 'You can only apply rate templates for your assigned resort');
    }

    const start = new Date(`${req.body.startDate}T00:00:00.000Z`);
    const end = new Date(`${req.body.endDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      throw new AppError(400, 'Invalid date range. startDate must be before or equal to endDate.');
    }

    const targets: Array<string | null> =
      req.body.roomTypeIds.length > 0 ? req.body.roomTypeIds : [null];

    const overlappingRules = await PricingRule.find({
      resortId: template.resortId,
      active: true,
      startDate: { $lte: end },
      endDate: { $gte: start },
    })
      .populate('roomTypeId', 'name')
      .lean();

    const conflicts = overlappingRules.filter((r) => {
      const rRt = r.roomTypeId
        ? String((r.roomTypeId as { _id?: unknown })._id ?? r.roomTypeId)
        : null;
      return targets.some((t) => t === null || rRt === null || t === rRt);
    });

    if (!req.body.confirm) {
      return res.json({
        preview: true,
        templateName: template.name,
        rulesToCreate: targets.map((rtId) => ({
          resortId: template.resortId.toString(),
          roomTypeId: rtId,
          title: template.name,
          startDate: req.body.startDate,
          endDate: req.body.endDate,
          multiplier: template.multiplier,
          fixedAdjustment: template.fixedAdjustment,
        })),
        conflicts: conflicts.map((c) => ({
          id: c._id.toString(),
          title: c.title,
          startDate: new Date(c.startDate).toISOString().slice(0, 10),
          endDate: new Date(c.endDate).toISOString().slice(0, 10),
          multiplier: c.multiplier,
        })),
      });
    }

    const createdRules = await PricingRule.insertMany(
      targets.map((rtId) => ({
        resortId: template.resortId,
        roomTypeId: rtId,
        title: template.name,
        startDate: start,
        endDate: end,
        multiplier: template.multiplier,
        fixedAdjustment: template.fixedAdjustment,
        active: true,
      }))
    );

    await recordAudit({
      req,
      action: 'RATE_TEMPLATE_APPLIED',
      entityType: 'RateTemplate',
      entityId: template._id.toString(),
      details: `Applied ${template.name} (${createdRules.length} rule(s))`,
    });

    res.status(201).json({ preview: false, createdRules });
  })
);

const thresholdSchema = z.object({
  resortId: z.string().min(1).optional(),
  warningThresholdPercent: z.number().min(1).max(100),
  criticalThresholdPercent: z.number().min(1).max(100),
  enabled: z.boolean().default(true),
});

router.get(
  '/occupancy-alerts',
  asyncHandler(async (req, res) => {
    const requestedResortId = req.query.resortId as string | undefined;
    if (
      req.user?.role !== 'admin' &&
      requestedResortId &&
      req.user?.assignedResortId &&
      requestedResortId !== req.user.assignedResortId
    ) {
      throw new AppError(403, 'You can only view occupancy alerts for your assigned resort');
    }
    const resortId = getScopedResortId(req, requestedResortId);
    if (!resortId) {
      return res.json({
        threshold: { warningThresholdPercent: 80, criticalThresholdPercent: 95, enabled: true },
        currentOccupancyPercent: 0,
        alerts: [],
      });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const dayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const [thresholdDoc, roomTypes, rooms, bookings] = await Promise.all([
      OccupancyThreshold.findOne({ resortId }).lean(),
      RoomType.find({ resortId }).select('name category').lean(),
      Room.find({ resortId }).select('roomTypeId isActive housekeepingStatus').lean(),
      Booking.find({
        resortId,
        status: { $in: ['pending', 'confirmed', 'checked_in'] },
        checkIn: { $lt: dayEnd },
        checkOut: { $gt: dayStart },
      })
        .select('roomTypeId')
        .lean(),
    ]);

    const threshold = {
      warningThresholdPercent: thresholdDoc?.warningThresholdPercent ?? 80,
      criticalThresholdPercent: thresholdDoc?.criticalThresholdPercent ?? 95,
      enabled: thresholdDoc?.enabled ?? true,
    };

    const sellableTotal = rooms.filter(
      (r) => r.isActive !== false && r.housekeepingStatus !== 'maintenance'
    ).length;
    const currentOccupancyPercent =
      sellableTotal > 0 ? Math.min(100, Math.round((bookings.length / sellableTotal) * 1000) / 10) : 0;

    const alerts = roomTypes.map((rt) => {
      const rtId = rt._id.toString();
      const rtSellable = rooms.filter(
        (r) =>
          r.roomTypeId.toString() === rtId &&
          r.isActive !== false &&
          r.housekeepingStatus !== 'maintenance'
      ).length;
      const rtBooked = bookings.filter((b) => b.roomTypeId.toString() === rtId).length;
      const occupancyPercent =
        rtSellable > 0 ? Math.min(100, Math.round((rtBooked / rtSellable) * 1000) / 10) : 0;

      let status: 'critical' | 'warning' | 'resolved' = 'resolved';
      if (threshold.enabled && rtSellable > 0) {
        if (occupancyPercent >= threshold.criticalThresholdPercent) status = 'critical';
        else if (occupancyPercent >= threshold.warningThresholdPercent) status = 'warning';
      }

      return {
        key: `${resortId}:${rtId}:${todayStr}`,
        roomTypeId: rtId,
        roomTypeName: rt.name,
        date: todayStr,
        sellableRooms: rtSellable,
        bookedRooms: rtBooked,
        occupancyPercent,
        status,
      };
    });

    res.json({
      threshold,
      currentOccupancyPercent,
      alerts,
    });
  })
);

router.put(
  '/occupancy-alerts/threshold',
  validateBody(thresholdSchema),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user?.role === 'admin';
    const assignedResortId = req.user?.assignedResortId;
    if (!isAdmin) {
      if (!assignedResortId) throw new AppError(403, 'No resort assigned to this manager account');
      if (req.body.resortId && req.body.resortId !== assignedResortId) {
        throw new AppError(403, 'You can only update thresholds for your assigned resort');
      }
    }
    const targetResortId = isAdmin ? req.body.resortId : assignedResortId;
    if (!targetResortId) throw new AppError(400, 'resortId is required');

    if (req.body.warningThresholdPercent > req.body.criticalThresholdPercent) {
      throw new AppError(400, 'Warning threshold cannot exceed critical threshold.');
    }

    const threshold = await OccupancyThreshold.findOneAndUpdate(
      { resortId: targetResortId },
      {
        resortId: targetResortId,
        warningThresholdPercent: req.body.warningThresholdPercent,
        criticalThresholdPercent: req.body.criticalThresholdPercent,
        enabled: req.body.enabled,
        updatedBy: req.user?.userId,
      },
      { upsert: true, new: true, runValidators: true }
    );

    await recordAudit({
      req,
      action: 'OCCUPANCY_THRESHOLD_UPDATED',
      entityType: 'OccupancyThreshold',
      entityId: threshold._id.toString(),
      details: `Warning ${threshold.warningThresholdPercent}%, Critical ${threshold.criticalThresholdPercent}%`,
    });

    res.json({ threshold });
  })
);

export default router;
```