import mongoose, { Schema } from 'mongoose';

export const handoverCategories = ['pending_task', 'guest_request', 'operational_issue'] as const;

const handoverNoteSchema = new Schema({
  resortId: { type: Schema.Types.ObjectId, ref: 'Resort', required: true },
  authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true },
  category: { type: String, enum: handoverCategories, required: true },
  note: { type: String, trim: true, required: true, maxlength: 1000 },
}, { timestamps: { createdAt: true, updatedAt: false } });

handoverNoteSchema.index({ resortId: 1, createdAt: -1, _id: -1 });

export const HandoverNote = mongoose.model('HandoverNote', handoverNoteSchema);
