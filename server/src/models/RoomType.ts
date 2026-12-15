import mongoose, { Schema, Document, Types } from 'mongoose';
import { ACCESSIBILITY_FEATURES } from '../config/accessibility.js';

export type RoomCategory = 'suite' | 'villa' | 'cabana' | 'penthouse';

export interface IRoomType extends Document {
  resortId: Types.ObjectId;
  name: string;
  category: RoomCategory;
  description: string;
  basePrice: number;
  maxGuests: number;
  sizeSqFt: number;
  bedConfig: string;
  amenities: string[];
  accessibilityFeatures?: string[];
  images: string[];
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const roomTypeSchema = new Schema<IRoomType>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['suite', 'villa', 'cabana', 'penthouse'],
      default: 'suite',
      required: true,
    },
    description: { type: String, required: true },
    basePrice: { type: Number, required: true, min: 1 },
    maxGuests: { type: Number, required: true, min: 1, max: 12 },
    sizeSqFt: { type: Number, default: 650 },
    bedConfig: { type: String, default: '1 King Bed' },
    amenities: [{ type: String }],
    accessibilityFeatures: {
      type: [{ type: String, enum: ACCESSIBILITY_FEATURES }],
      default: [],
    },
    images: [{ type: String }],
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomTypeSchema.index({ resortId: 1, basePrice: 1 });

export const RoomType = mongoose.model<IRoomType>('RoomType', roomTypeSchema);
