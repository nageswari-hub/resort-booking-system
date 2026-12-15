import mongoose, { Schema, Document, Types } from 'mongoose';

export type RosterRequestStatus = 'pending' | 'approved' | 'rejected';

export interface IRosterChangeRequest extends Document {
  resortId: Types.ObjectId;
  staffUserId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  requestType: 'shift_change' | 'department_transfer' | 'status_change';
  details: string;
  status: RosterRequestStatus;
  createdAt: Date;
  updatedAt: Date;
}

const rosterChangeRequestSchema = new Schema<IRosterChangeRequest>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    staffUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestType: {
      type: String,
      enum: ['shift_change', 'department_transfer', 'status_change'],
      required: true,
    },
    details: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

rosterChangeRequestSchema.index({ resortId: 1, createdAt: -1 });

export const RosterChangeRequest = mongoose.model<IRosterChangeRequest>(
  'RosterChangeRequest',
  rosterChangeRequestSchema
);
