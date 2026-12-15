import mongoose, { Document, Schema, Types } from 'mongoose';

export const resortOnboardingStepIds = [
  'profile',
  'contact',
  'location',
  'amenities',
  'images',
  'manager',
  'operations',
] as const;

export type ResortOnboardingStepId = (typeof resortOnboardingStepIds)[number];

export interface IResortOnboardingEvidence {
  step: ResortOnboardingStepId;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: Types.ObjectId;
  uploadedAt: Date;
}

export interface IResortOnboardingDraft extends Document {
  resortId: Types.ObjectId;
  profile: { name: string; tagline: string; description: string };
  contact: { email: string; phone: string };
  location: { city: string; country: string };
  amenities: string[];
  images: { heroImage: string; gallery: string[] };
  managerId?: Types.ObjectId | null;
  operations: { checkInTime: string; checkOutTime: string };
  evidence: IResortOnboardingEvidence[];
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const evidenceSchema = new Schema<IResortOnboardingEvidence>(
  {
    step: { type: String, enum: resortOnboardingStepIds, required: true },
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, required: true },
  },
  { _id: false }
);

const draftSchema = new Schema<IResortOnboardingDraft>(
  {
    resortId: { type: Schema.Types.ObjectId, required: true, unique: true },
    profile: {
      name: { type: String, default: '' },
      tagline: { type: String, default: '' },
      description: { type: String, default: '' },
    },
    contact: {
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    location: {
      city: { type: String, default: '' },
      country: { type: String, default: '' },
    },
    amenities: { type: [String], default: [] },
    images: {
      heroImage: { type: String, default: '' },
      gallery: { type: [String], default: [] },
    },
    managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    operations: {
      checkInTime: { type: String, default: '' },
      checkOutTime: { type: String, default: '' },
    },
    evidence: { type: [evidenceSchema], default: [] },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

draftSchema.index({ publishedAt: 1, updatedAt: -1 });

export const ResortOnboardingDraft = mongoose.model<IResortOnboardingDraft>(
  'ResortOnboardingDraft',
  draftSchema
);
