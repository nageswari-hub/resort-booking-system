import mongoose, { Schema, Document, Types } from 'mongoose';

export type UserRole = 'guest' | 'staff' | 'manager' | 'admin';

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  assignedResortId?: Types.ObjectId | null;
  favoriteResortIds?: Types.ObjectId[];
  phone?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['guest', 'staff', 'manager', 'admin'],
      default: 'guest',
      required: true,
    },
    assignedResortId: { type: Schema.Types.ObjectId, ref: 'Resort', default: null },
    favoriteResortIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Resort' }],
      default: [],
      select: false,
    },
    phone: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, assignedResortId: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
