import mongoose from 'mongoose';

const MobilePushDeviceSchema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  token: String,
  preferences: {
    newRescue: { type: Boolean, default: false },
    caseUpdate: { type: Boolean, default: false },
    chat: { type: Boolean, default: false },
  },
  registeredAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });

MobilePushDeviceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
MobilePushDeviceSchema.index({ token: 1 }, { unique: true, sparse: true });
MobilePushDeviceSchema.index({ sessionId: 1 }, { unique: true });

export default mongoose.models.MobilePushDevice || mongoose.model('MobilePushDevice', MobilePushDeviceSchema);
