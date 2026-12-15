import mongoose, { Schema, Document, Types } from 'mongoose';

export type KpiType = 'occupancy' | 'adr' | 'revenue' | 'bookings';
export type KpiUnit = 'percent' | 'currency' | 'count';

export interface IKpiTarget extends Document {
  resortId: Types.ObjectId;
  kpi: KpiType;
  unit: KpiUnit;
  targetValue: number;
  startDate: Date;
  endDate: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const kpiTargetSchema = new Schema<IKpiTarget>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    kpi: {
      type: String,
      enum: ['occupancy', 'adr', 'revenue', 'bookings'],
      required: true,
    },
    unit: {
      type: String,
      enum: ['percent', 'currency', 'count'],
      required: true,
    },
    targetValue: { type: Number, required: true, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

kpiTargetSchema.index({ resortId: 1, kpi: 1, startDate: 1, endDate: 1 });

export const KpiTarget = mongoose.model<IKpiTarget>('KpiTarget', kpiTargetSchema);
