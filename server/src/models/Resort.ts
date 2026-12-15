import mongoose, { Schema, Document } from 'mongoose';

export type ResortStatus = 'active' | 'maintenance' | 'archived';

export interface IResort extends Document {
  name: string;
  slug: string;
  location: string;
  country: string;
  contactEmail: string;
  contactPhone: string;
  tagline: string;
  description: string;
  heroImage: string;
  gallery: string[];
  amenities: string[];
  checkInTime: string;
  checkOutTime: string;
  rating: number;
  status: ResortStatus;
  createdAt: Date;
  updatedAt: Date;
}

const resortSchema = new Schema<IResort>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    location: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    contactEmail: { type: String, trim: true, default: '' },
    contactPhone: { type: String, trim: true, default: '' },
    tagline: { type: String, default: '' },
    description: { type: String, required: true },
    heroImage: { type: String, required: true },
    gallery: [{ type: String }],
    amenities: [{ type: String }],
    checkInTime: { type: String, default: '15:00' },
    checkOutTime: { type: String, default: '11:00' },
    rating: { type: Number, default: 4.8, min: 1, max: 5 },
    status: {
      type: String,
      enum: ['active', 'maintenance', 'archived'],
      default: 'active',
    },
  },
  { timestamps: true }
);

resortSchema.index({ status: 1, location: 1 });

export const Resort = mongoose.model<IResort>('Resort', resortSchema);
