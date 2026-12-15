import mongoose, { Schema, Document, Types } from 'mongoose';

export type RateTemplateStatus = 'draft' | 'active' | 'inactive';

export interface IRateTemplate extends Document {
  resortId: Types.ObjectId;
  name: string;
  description: string;
  multiplier: number;
  fixedAdjustment: number;
  status: RateTemplateStatus;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const rateTemplateSchema = new Schema<IRateTemplate>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    multiplier: { type: Number, required: true, min: 0.3, max: 5.0 },
    fixedAdjustment: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'active', 'inactive'],
      default: 'draft',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

rateTemplateSchema.index({ resortId: 1, name: 1 });

export const RateTemplate = mongoose.model<IRateTemplate>('RateTemplate', rateTemplateSchema);
