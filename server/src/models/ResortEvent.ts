import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IResortEvent extends Document {
  resortId: Types.ObjectId;
  title: string;
  description: string;
  startDate: Date;
  endDate: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const resortEventSchema = new Schema<IResortEvent>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

resortEventSchema.index({ resortId: 1, startDate: 1, endDate: 1 });

export const ResortEvent = mongoose.model<IResortEvent>('ResortEvent', resortEventSchema);
