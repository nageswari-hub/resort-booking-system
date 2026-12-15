import mongoose, { Schema, Document, Types } from 'mongoose';

export type NotificationCategory = 'occupancy' | 'inventory' | 'maintenance' | 'roster';
export type NotificationPriority = 'high' | 'medium' | 'low';

export interface IManagerNotification extends Document {
  resortId: Types.ObjectId;
  eventKey: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  description: string;
  targetSectionId?: string;
  read: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const managerNotificationSchema = new Schema<IManagerNotification>(
  {
    resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
    eventKey: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['occupancy', 'inventory', 'maintenance', 'roster'],
      required: true,
    },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    targetSectionId: { type: String },
    read: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: true }
);

managerNotificationSchema.index({ resortId: 1, eventKey: 1 }, { unique: true });
managerNotificationSchema.index({ resortId: 1, read: 1, createdAt: -1 });

export const ManagerNotification = mongoose.model<IManagerNotification>(
  'ManagerNotification',
  managerNotificationSchema
);
