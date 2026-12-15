import mongoose, { Schema, Document, Types } from 'mongoose';

export type DutyDepartment = 'front_desk' | 'housekeeping' | 'concierge' | 'maintenance' | 'dining';

export interface IDutySchedule extends Document {
  resortId: Types.ObjectId;
  staffUserId: Types.ObjectId;
  department: DutyDepartment;
  dutyDate: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  startAtUtc: Date;
  endAtUtc: Date;
  status: 'scheduled' | 'cancelled';
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const dutyScheduleSchema = new Schema<IDutySchedule>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    staffUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    department: {
      type: String,
      enum: ['front_desk', 'housekeeping', 'concierge', 'maintenance', 'dining'],
      required: true,
    },
    dutyDate: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    isOvernight: { type: Boolean, default: false },
    startAtUtc: { type: Date, required: true },
    endAtUtc: { type: Date, required: true },
    status: { type: String, enum: ['scheduled', 'cancelled'], default: 'scheduled' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

dutyScheduleSchema.index({ resortId: 1, dutyDate: 1 });
dutyScheduleSchema.index({ staffUserId: 1, startAtUtc: 1, endAtUtc: 1 });

export const DutySchedule = mongoose.model<IDutySchedule>('DutySchedule', dutyScheduleSchema);
