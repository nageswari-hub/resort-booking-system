import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAmenityTemplate extends Document {
  resortId: Types.ObjectId;
  name: string;
  description: string;
  amenities: string[];
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const amenityTemplateSchema = new Schema<IAmenityTemplate>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    amenities: [{ type: String, required: true }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

amenityTemplateSchema.index({ resortId: 1, name: 1 });

export const AmenityTemplate = mongoose.model<IAmenityTemplate>(
  'AmenityTemplate',
  amenityTemplateSchema
);
