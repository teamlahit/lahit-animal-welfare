import mongoose from 'mongoose';

const MobileSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  userSessionVersion: { type: Number, default: 0 },
  refreshTokenHash: { type: String, required: true, select: false },
  previousRefreshTokenHash: { type: String, default: null, select: false },
  previousRefreshExpiresAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: { type: Date, default: null },
}, { versionKey: false });

MobileSessionSchema.index({ userId: 1, revokedAt: 1 });

export default mongoose.models.MobileSession || mongoose.model('MobileSession', MobileSessionSchema);
