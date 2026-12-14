import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPricingRule extends Document {
  resortId: Types.ObjectId;
  roomTypeId?: Types.ObjectId | null;
  title: string;
  startDate: Date;
  endDate: Date;
  multiplier: number;
  fixedAdjustment: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const pricingRuleSchema = new Schema<IPricingRule>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', default: null },
    title: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    multiplier: { type: Number, default: 1.0, min: 0.3, max: 5.0 },
    fixedAdjustment: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

pricingRuleSchema.index({ resortId: 1, active: 1, startDate: 1, endDate: 1 });

export const PricingRule = mongoose.model<IPricingRule>('PricingRule', pricingRuleSchema);
