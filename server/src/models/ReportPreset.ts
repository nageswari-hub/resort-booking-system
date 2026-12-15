import mongoose, { Schema, Document, Types } from 'mongoose';

export type SupportedReportType =
  | 'revenue_trends'
  | 'pickup_pace'
  | 'room_type_perf'
  | 'cancellation_analytics'
  | 'lead_time'
  | 'service_analytics'
  | 'ticket_workload'
  | 'housekeeping_metrics';

export interface IReportPreset extends Document {
  resortId: Types.ObjectId;
  managerUserId: Types.ObjectId;
  name: string;
  description: string;
  reportType: SupportedReportType;
  filters: {
    startDate?: string;
    endDate?: string;
    roomTypeId?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const reportPresetSchema = new Schema<IReportPreset>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    managerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    reportType: {
      type: String,
      enum: [
        'revenue_trends',
        'pickup_pace',
        'room_type_perf',
        'cancellation_analytics',
        'lead_time',
        'service_analytics',
        'ticket_workload',
        'housekeeping_metrics',
      ],
      required: true,
    },
    filters: {
      startDate: { type: String },
      endDate: { type: String },
      roomTypeId: { type: String },
    },
  },
  { timestamps: true }
);

reportPresetSchema.index({ resortId: 1, managerUserId: 1, updatedAt: -1 });

export const ReportPreset = mongoose.model<IReportPreset>('ReportPreset', reportPresetSchema);
