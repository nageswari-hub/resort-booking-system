import mongoose, { Schema, Document, Types } from 'mongoose';

export type BookingStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';
export type PaymentStatus = 'paid' | 'pending' | 'refunded';

export interface IAddOnItem {
  code: string;
  name: string;
  price: number;
  quantity: number;
}

export interface IPricingBreakdown {
  baseNightlyRate: number;
  adjustedNightlyRate: number;
  nights: number;
  roomSubtotal: number;
  addOnsTotal: number;
  taxes: number;
  totalAmount: number;
  appliedRuleTitles: string[];
}

export interface IBooking extends Document {
  bookingCode: string;
  resortId: Types.ObjectId;
  roomTypeId: Types.ObjectId;
  roomId: Types.ObjectId;
  guestId: Types.ObjectId;
  checkIn: Date;
  checkOut: Date;
  guestsCount: number;
  nights: number;
  addOns: IAddOnItem[];
  pricingBreakdown: IPricingBreakdown;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  specialRequests?: string;
  requestedArrivalTime?: string;
  earlyCheckInStatus?: 'pending' | 'approved' | 'rejected';
  requestedCheckoutTime?: string;
  lateCheckoutStatus?: 'pending' | 'approved' | 'rejected';
  specialRequestsFulfilled?: boolean;
  checkedInAt?: Date | null;
  checkedOutAt?: Date | null;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const addOnSchema = new Schema<IAddOnItem>(
  {
    code: { type: String, required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, default: 1 },
  },
  { _id: false }
);

const pricingBreakdownSchema = new Schema<IPricingBreakdown>(
  {
    baseNightlyRate: { type: Number, required: true },
    adjustedNightlyRate: { type: Number, required: true },
    nights: { type: Number, required: true },
    roomSubtotal: { type: Number, required: true },
    addOnsTotal: { type: Number, default: 0 },
    taxes: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    appliedRuleTitles: [{ type: String }],
  },
  { _id: false }
);

const bookingSchema = new Schema<IBooking>(
  {
    bookingCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    guestId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, required: true },
    guestsCount: { type: Number, required: true, min: 1 },
    nights: { type: Number, required: true, min: 1 },
    addOns: { type: [addOnSchema], default: [] },
    pricingBreakdown: { type: pricingBreakdownSchema, required: true },
    status: {
      type: String,
      enum: ['confirmed', 'checked_in', 'checked_out', 'cancelled'],
      default: 'confirmed',
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'pending', 'refunded'],
      default: 'paid',
    },
    specialRequests: { type: String, default: '' },
    requestedArrivalTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    earlyCheckInStatus: { type: String, enum: ['pending', 'approved', 'rejected'] },
    requestedCheckoutTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    lateCheckoutStatus: { type: String, enum: ['pending', 'approved', 'rejected'] },
    specialRequestsFulfilled: { type: Boolean, default: false },
    checkedInAt: { type: Date, default: null },
    checkedOutAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

bookingSchema.index({ resortId: 1, roomId: 1, checkIn: 1, checkOut: 1, status: 1 });
bookingSchema.index({ guestId: 1, createdAt: -1 });
bookingSchema.index({ resortId: 1, status: 1, checkIn: 1 });

export const Booking = mongoose.model<IBooking>('Booking', bookingSchema);
