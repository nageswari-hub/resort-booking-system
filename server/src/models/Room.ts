import mongoose, { Schema, Document, Types } from 'mongoose';

export type HousekeepingStatus = 'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance';

export const CLEANING_ITEMS = [
  'Bed preparation', 'Bathroom cleaning', 'Floor cleaning', 'Towel replacement', 'Toiletries replenishment',
] as const;

export interface IRoom extends Document {
  resortId: Types.ObjectId;
  roomTypeId: Types.ObjectId;
  roomNumber: string;
  floor: number;
  housekeepingStatus: HousekeepingStatus;
  assignedTo?: Types.ObjectId | null;
  cleaningChecklist: string[];
  isActive: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new Schema<IRoom>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    roomNumber: { type: String, required: true, trim: true },
    floor: { type: Number, default: 1 },
    housekeepingStatus: {
      type: String,
      enum: ['available', 'occupied', 'dirty', 'cleaning', 'maintenance'],
      default: 'available',
    },
    isActive: { type: Boolean, default: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null, select: false },
    cleaningChecklist: { type: [String], enum: CLEANING_ITEMS, default: [], select: false },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

roomSchema.index({ resortId: 1, roomNumber: 1 }, { unique: true });
roomSchema.index({ resortId: 1, roomTypeId: 1, isActive: 1 });

export const Room = mongoose.model<IRoom>('Room', roomSchema);
