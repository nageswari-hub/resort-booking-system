import { Router } from 'express';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { parseAccessibilityFeatureQuery } from '../config/accessibility.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import {
  AVAILABLE_ADDONS,
  calculateDynamicPricing,
  findAvailableRoomsForType,
  parseDateRange,
} from '../services/availability.js';

const router = Router();

router.get(
  '/addons',
  asyncHandler(async (_req, res) => {
    res.json({ addons: Object.values(AVAILABLE_ADDONS) });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, status } = req.query;
    const accessibilityFeatures = parseAccessibilityFeatureQuery(req.query.accessibility);
    const filter: Record<string, unknown> = {};
    filter.status = status && typeof status === 'string' ? status : 'active';

    if (search && typeof search === 'string' && search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: rx }, { location: rx }, { country: rx }, { tagline: rx }];
    }

    const resorts = await Resort.find(filter).sort({ rating: -1, createdAt: -1 }).lean();

    const roomTypeFilter: Record<string, unknown> = {
      resortId: { $in: resorts.map((r) => r._id) },
    };
    if (accessibilityFeatures.length > 0) {
      roomTypeFilter.active = true;
      roomTypeFilter.accessibilityFeatures = { $all: accessibilityFeatures };
    }

    const roomTypes = await RoomType.find(roomTypeFilter)
      .select('resortId basePrice maxGuests')
      .lean();

    const priceMap = new Map<string, { minPrice: number; maxGuests: number; roomTypesCount: number }>();
    for (const rt of roomTypes) {
      const key = rt.resortId.toString();
      const prev = priceMap.get(key);
      if (!prev) {
        priceMap.set(key, { minPrice: rt.basePrice, maxGuests: rt.maxGuests, roomTypesCount: 1 });
      } else {
        priceMap.set(key, {
          minPrice: Math.min(prev.minPrice, rt.basePrice),
          maxGuests: Math.max(prev.maxGuests, rt.maxGuests),
          roomTypesCount: prev.roomTypesCount + 1,
        });
      }
    }

    const matchingResorts =
      accessibilityFeatures.length > 0
        ? resorts.filter((resort) => priceMap.has(resort._id.toString()))
        : resorts;

    const enriched = matchingResorts.map((r) => {
      const meta = priceMap.get(r._id.toString());
      return {
        ...r,
        startingPrice: meta?.minPrice ?? 0,
        maxGuests: meta?.maxGuests ?? 2,
        roomTypesCount: meta?.roomTypesCount ?? 0,
      };
    });

    res.json({ resorts: enriched });
  })
);

router.get(
  '/:idOrSlug',
  asyncHandler(async (req, res) => {
    const accessibilityFeatures = parseAccessibilityFeatureQuery(req.query.accessibility);
    const rawIdOrSlug = req.params.idOrSlug;
    const idOrSlug = Array.isArray(rawIdOrSlug) ? rawIdOrSlug[0] : rawIdOrSlug;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
    const resort = await Resort.findOne(isObjectId ? { _id: idOrSlug } : { slug: idOrSlug }).lean();

    if (!resort) {
      throw new AppError(404, 'Resort not found.');
    }

    const roomTypeFilter: Record<string, unknown> = { resortId: resort._id };
    if (accessibilityFeatures.length > 0) {
      roomTypeFilter.active = true;
      roomTypeFilter.accessibilityFeatures = { $all: accessibilityFeatures };
    }
    const roomTypes = await RoomType.find(roomTypeFilter).sort({ basePrice: 1 }).lean();

    const checkInParam = req.query.checkIn as string | undefined;
    const checkOutParam = req.query.checkOut as string | undefined;
    const guestsParam = Number(req.query.guests || 2);

    let enrichedRoomTypes;
    if (checkInParam && checkOutParam) {
      const { checkIn, checkOut, nights } = parseDateRange(checkInParam, checkOutParam);
      enrichedRoomTypes = await Promise.all(
        roomTypes.map(async (rt) => {
          const availableRooms = await findAvailableRoomsForType({
            resortId: resort._id,
            roomTypeId: rt._id,
            checkIn,
            checkOut,
          });
          const { pricingBreakdown } = await calculateDynamicPricing({
            resortId: resort._id,
            roomTypeId: rt._id,
            basePrice: rt.basePrice,
            checkIn,
            checkOut,
            nights,
          });
          return {
            ...rt,
            availableCount: availableRooms.length,
            meetsGuestCount: rt.maxGuests >= guestsParam,
            pricingPreview: pricingBreakdown,
          };
        })
      );
    } else {
      enrichedRoomTypes = roomTypes.map((rt) => ({
        ...rt,
        availableCount: null,
        meetsGuestCount: rt.maxGuests >= guestsParam,
        pricingPreview: null,
      }));
    }

    res.json({ resort, roomTypes: enrichedRoomTypes });
  })
);

export default router;
