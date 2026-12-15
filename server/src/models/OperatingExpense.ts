import mongoose, { Schema, Document, Types } from 'mongoose';

export type ExpenseCategory =
  | 'maintenance'
  | 'housekeeping'
  | 'utilities'
  | 'salaries'
  | 'supplies'
  | 'other';

export interface IOperatingExpense extends Document {
  resortId: Types.ObjectId;
  title: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  expenseDate: Date;
  recordedBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const operatingExpenseSchema = new Schema<IOperatingExpense>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    category: {
      type: String,
      enum: ['maintenance', 'housekeeping', 'utilities', 'salaries', 'supplies', 'other'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, default: 'USD', uppercase: true, trim: true },
    expenseDate: { type: Date, required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

operatingExpenseSchema.index({ resortId: 1, expenseDate: -1 });

export const OperatingExpense = mongoose.model<IOperatingExpense>(
  'OperatingExpense',
  operatingExpenseSchema
);
