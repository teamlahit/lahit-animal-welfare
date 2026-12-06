import mongoose from 'mongoose';

const MobileLoginAttemptSchema = new mongoose.Schema({
  keyHash: { type: String, required: true, unique: true },
  attempts: { type: Number, default: 0 },
  windowStartedAt: { type: Date, required: true },
  blockedUntil: { type: Date, default: null },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export default mongoose.models.MobileLoginAttempt || mongoose.model('MobileLoginAttempt', MobileLoginAttemptSchema);
