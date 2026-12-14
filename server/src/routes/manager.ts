import { Router } from 'express';
import { z } from 'zod';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { Room } from '../models/Room.js';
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
  resortId: z.string().min(1),
  roomTypeId: z.string().min(1),
  roomNumber: z.string().min(1).max(20),
  floor: z.number().int().min(1).max(50).optional(),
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

    res.json({
      activeResortId: resortId || null,
      resorts,
      analytics,
      roomTypes,
      rooms,
      pricingRules,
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

router.post(
  '/rooms',
  validateBody(createRoomSchema),
  asyncHandler(async (req, res) => {
    const room = await Room.create(req.body);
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

export default router;
