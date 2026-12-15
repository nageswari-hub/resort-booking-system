import mongoose, { ClientSession, Types } from 'mongoose';
import { Booking, IAddOnItem, IPricingBreakdown } from '../models/Booking.js';
import { PricingRule } from '../models/PricingRule.js';
import { Room } from '../models/Room.js';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { AppError } from '../middleware/errorHandler.js';

export const AVAILABLE_ADDONS: Record<string, { code: string; name: string; price: number }> = {
  SPA_RITUAL: { code: 'SPA_RITUAL', name: 'Couples Coastal Spa Ritual', price: 180 },
  AIRPORT_TRANSFER: { code: 'AIRPORT_TRANSFER', name: 'Private Chauffeur Airport Transfer', price: 95 },
  SUNSET_DINING: { code: 'SUNSET_DINING', name: 'Private Beachfront Sunset Tasting', price: 150 },
  BREAKFAST_DAILY: { code: 'BREAKFAST_DAILY', name: 'Artisanal Villa Breakfast Package', price: 65 },
};

const TAX_RATE = 0.12;

export function parseDateRange(checkInInput: string | Date, checkOutInput: string | Date) {
  const checkIn = new Date(checkInInput);
  const checkOut = new Date(checkOutInput);

  if (Number.isNaN(checkIn.getTime()) || Number.isNaN(checkOut.getTime())) {
    throw new AppError(400, 'Invalid check-in or check-out date.');
  }

  // Normalize to UTC noon to eliminate timezone off-by-one artifacts
  const normIn = new Date(Date.UTC(checkIn.getUTCFullYear(), checkIn.getUTCMonth(), checkIn.getUTCDate(), 12, 0, 0));
  const normOut = new Date(Date.UTC(checkOut.getUTCFullYear(), checkOut.getUTCMonth(), checkOut.getUTCDate(), 12, 0, 0));

  const diffMs = normOut.getTime() - normIn.getTime();
  const nights = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (nights < 1) {
    throw new AppError(400, 'Check-out date must be at least 1 night after check-in date.');
  }
  if (nights > 60) {
    throw new AppError(400, 'Maximum single reservation length is 60 nights.');
  }
  return { checkIn: normIn, checkOut: normOut, nights };
}

export async function findAvailableRoomsForType(params: {
  resortId: string | Types.ObjectId;
  roomTypeId: string | Types.ObjectId;
  checkIn: Date;
  checkOut: Date;
  session?: ClientSession;
}) {
  const { resortId, roomTypeId, checkIn, checkOut, session } = params;

  const roomsQuery = Room.find({
    resortId,
    roomTypeId,
    isActive: true,
    housekeepingStatus: { $ne: 'maintenance' },
  }).sort({ roomNumber: 1 });
  if (session) roomsQuery.session(session);
  const rooms = await roomsQuery.lean();

  if (rooms.length === 0) return [];

  const overlappingQuery = Booking.find({
    resortId,
    roomTypeId,
    status: { $in: ['confirmed', 'checked_in'] },
    checkIn: { $lt: checkOut },
    checkOut: { $gte: new Date(checkIn).setUTCHours(0, 0, 0, 0) },
  }).select('roomId checkOut lateCheckoutStatus');
  if (session) overlappingQuery.session(session);
  const overlapping = await overlappingQuery.lean();

  // A late departure may still leave time for the next standard arrival.
  const arrival = new Date(checkIn);
  if (overlapping.some(b => b.lateCheckoutStatus === 'approved')) {
    const resort = await Resort.findById(resortId).select('checkInTime').session(session ?? null);
    if (resort) {
      const [hour, minute] = resort.checkInTime.split(':').map(Number);
      arrival.setUTCHours(hour, minute, 0, 0);
    }
  }
  const blockedIds = new Set(overlapping
    .filter(b => b.checkOut > (b.lateCheckoutStatus === 'approved' ? arrival : checkIn))
    .map(b => b.roomId.toString()));
  return rooms.filter((r) => !blockedIds.has(r._id.toString()));
}

export async function calculateDynamicPricing(params: {
  resortId: string | Types.ObjectId;
  roomTypeId: string | Types.ObjectId;
  basePrice: number;
  checkIn: Date;
  checkOut: Date;
  nights: number;
  addOnCodes?: string[];
  session?: ClientSession;
}): Promise<{ pricingBreakdown: IPricingBreakdown; resolvedAddOns: IAddOnItem[] }> {
  const { resortId, roomTypeId, basePrice, checkIn, checkOut, nights, addOnCodes = [], session } = params;

  const rulesQuery = PricingRule.find({
    resortId,
    active: true,
    startDate: { $lt: checkOut },
    endDate: { $gt: checkIn },
    $or: [{ roomTypeId: null }, { roomTypeId }],
  });
  if (session) rulesQuery.session(session);
  const rules = await rulesQuery.lean();

  let adjustedNightlyRate = basePrice;
  const appliedRuleTitles: string[] = [];

  for (const rule of rules) {
    adjustedNightlyRate = adjustedNightlyRate * rule.multiplier + rule.fixedAdjustment;
    appliedRuleTitles.push(rule.title);
  }
  adjustedNightlyRate = Math.max(50, Math.round(adjustedNightlyRate * 100) / 100);

  const roomSubtotal = Math.round(adjustedNightlyRate * nights * 100) / 100;

  const resolvedAddOns: IAddOnItem[] = [];
  for (const code of addOnCodes) {
    const item = AVAILABLE_ADDONS[code];
    if (item) {
      resolvedAddOns.push({ ...item, quantity: 1 });
    }
  }
  const addOnsTotal = resolvedAddOns.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const taxable = roomSubtotal + addOnsTotal;
  const taxes = Math.round(taxable * TAX_RATE * 100) / 100;
  const totalAmount = Math.round((taxable + taxes) * 100) / 100;

  return {
    resolvedAddOns,
    pricingBreakdown: {
      baseNightlyRate: basePrice,
      adjustedNightlyRate,
      nights,
      roomSubtotal,
      addOnsTotal,
      taxes,
      totalAmount,
      appliedRuleTitles,
    },
  };
}

export async function runWithOptionalTransaction<T>(
  work: (session?: ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('Transaction numbers are only allowed on a replica set')) {
      return work(undefined);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

function generateBookingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `AUR-${suffix}`;
}

export async function createAtomicBooking(params: {
  resortId: string;
  roomTypeId: string;
  guestId: string;
  checkInInput: string | Date;
  checkOutInput: string | Date;
  guestsCount: number;
  addOnCodes?: string[];
  specialRequests?: string;
  requestedArrivalTime?: string;
}) {
  const { checkIn, checkOut, nights } = parseDateRange(params.checkInInput, params.checkOutInput);
  if (params.requestedArrivalTime) {
    const resort = await Resort.findById(params.resortId).select('checkInTime');
    if (!resort || params.requestedArrivalTime >= resort.checkInTime) {
      throw new AppError(400, 'Early arrival must be before the resort check-in time.');
    }
  }

  return runWithOptionalTransaction(async (session) => {
    const roomTypeQuery = RoomType.findOne({ _id: params.roomTypeId, resortId: params.resortId });
    if (session) roomTypeQuery.session(session);
    const roomType = await roomTypeQuery;

    if (!roomType) {
      throw new AppError(404, 'Selected room category was not found at this resort.');
    }
    if (params.guestsCount > roomType.maxGuests) {
      throw new AppError(
        400,
        `${roomType.name} accommodates up to ${roomType.maxGuests} guests.`
      );
    }

    const availableRooms = await findAvailableRoomsForType({
      resortId: params.resortId,
      roomTypeId: params.roomTypeId,
      checkIn,
      checkOut,
      session,
    });

    if (availableRooms.length === 0) {
      throw new AppError(
        409,
        `No units of ${roomType.name} are available for the selected dates.`
      );
    }

    const assignedRoom = availableRooms[0];
    const { pricingBreakdown, resolvedAddOns } = await calculateDynamicPricing({
      resortId: params.resortId,
      roomTypeId: params.roomTypeId,
      basePrice: roomType.basePrice,
      checkIn,
      checkOut,
      nights,
      addOnCodes: params.addOnCodes,
      session,
    });

    const [created] = await Booking.create(
      [
        {
          bookingCode: generateBookingCode(),
          resortId: params.resortId,
          roomTypeId: params.roomTypeId,
          roomId: assignedRoom._id,
          guestId: params.guestId,
          checkIn,
          checkOut,
          guestsCount: params.guestsCount,
          nights,
          addOns: resolvedAddOns,
          pricingBreakdown,
          status: 'confirmed',
          paymentStatus: 'paid',
          specialRequests: params.specialRequests || '',
          requestedArrivalTime: params.requestedArrivalTime,
          earlyCheckInStatus: params.requestedArrivalTime ? 'pending' : undefined,
        },
      ],
      session ? { session } : undefined
    );

    return { booking: created, roomType, assignedRoom };
  });
}
