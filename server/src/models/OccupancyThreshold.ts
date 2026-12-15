import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IOccupancyThreshold extends Document {
  resortId: Types.ObjectId;
  warningThresholdPercent: number;
  criticalThresholdPercent: number;
  enabled: boolean;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const occupancyThresholdSchema = new Schema<IOccupancyThreshold>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true, unique: true },
    warningThresholdPercent: { type: Number, required: true, min: 1, max: 100, default: 80 },
    criticalThresholdPercent: { type: Number, required: true, min: 1, max: 100, default: 95 },
    enabled: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const OccupancyThreshold = mongoose.model<IOccupancyThreshold>(
  'OccupancyThreshold',
  occupancyThresholdSchema
);
