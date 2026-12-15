import mongoose, { Schema, Document, Types } from 'mongoose';

export type BudgetCategory =
  | 'revenue'
  | 'maintenance'
  | 'housekeeping'
  | 'utilities'
  | 'salaries'
  | 'supplies'
  | 'other';

export interface IResortBudget extends Document {
  resortId: Types.ObjectId;
  periodType: 'monthly' | 'quarterly';
  periodKey: string;
  category: BudgetCategory;
  budgetAmount: number;
  currency: string;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const resortBudgetSchema = new Schema<IResortBudget>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    periodType: { type: String, enum: ['monthly', 'quarterly'], required: true },
    periodKey: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['revenue', 'maintenance', 'housekeeping', 'utilities', 'salaries', 'supplies', 'other'],
      required: true,
    },
    budgetAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD', uppercase: true, trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

resortBudgetSchema.index({ resortId: 1, periodKey: 1, category: 1 }, { unique: true });

export const ResortBudget = mongoose.model<IResortBudget>('ResortBudget', resortBudgetSchema);
