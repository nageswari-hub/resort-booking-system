import mongoose, { Schema, Document, Types } from 'mongoose';

export type ServiceCategory = 'housekeeping' | 'concierge' | 'dining' | 'spa' | 'maintenance';
export type ServicePriority = 'low' | 'normal' | 'high' | 'urgent';
export type ServiceStatus = 'open' | 'in_progress' | 'resolved';

export interface IServiceRequest extends Document {
  resortId: Types.ObjectId;
  bookingId?: Types.ObjectId;
  reportedBy?: Types.ObjectId;
  roomId?: Types.ObjectId | null;
  guestId?: Types.ObjectId;
  category: ServiceCategory;
  title: string;
  notes: string;
  priority: ServicePriority;
  status: ServiceStatus;
  assignedTo?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const serviceRequestSchema = new Schema<IServiceRequest>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: function () { return !this.reportedBy; } },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    guestId: { type: Schema.Types.ObjectId, ref: 'User', required: function () { return !this.reportedBy; } },
    category: {
      type: String,
      enum: ['housekeeping', 'concierge', 'dining', 'spa', 'maintenance'],
      default: 'concierge',
    },
    title: { type: String, required: true, trim: true },
    notes: { type: String, default: '' },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

serviceRequestSchema.index({ resortId: 1, status: 1, createdAt: -1 });
serviceRequestSchema.index({ guestId: 1, createdAt: -1 });

export const ServiceRequest = mongoose.model<IServiceRequest>('ServiceRequest', serviceRequestSchema);
