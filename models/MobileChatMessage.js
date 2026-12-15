import mongoose from 'mongoose';

const MobileChatMessageSchema = new mongoose.Schema({
  threadId: { type: String, enum: ['team', 'staff'], required: true, index: true },
  authorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true, trim: true, maxlength: 160 },
  authorRole: { type: String, enum: ['admin', 'editor', 'volunteer'], required: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  replyTo: {
    id: String,
    authorName: String,
    text: String,
  },
  idempotencyKey: { type: String, required: true },
  payloadHash: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

MobileChatMessageSchema.index({ threadId: 1, createdAt: -1, _id: -1 });
MobileChatMessageSchema.index({ authorUserId: 1, threadId: 1, idempotencyKey: 1 }, { unique: true });

export default mongoose.models.MobileChatMessage || mongoose.model('MobileChatMessage', MobileChatMessageSchema);
