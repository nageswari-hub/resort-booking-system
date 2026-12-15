import { Schema, model } from 'mongoose';

const schema = new Schema({
  resortId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  key: { type: String, required: true },
  readAt: { type: Date, default: Date.now },
});
schema.index({ resortId: 1, userId: 1, key: 1 }, { unique: true });

export const NotificationRead = model('NotificationRead', schema);
