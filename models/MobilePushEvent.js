import mongoose from 'mongoose';

const MobilePushEventSchema = new mongoose.Schema({
  _id: String,
  kind: { type: String, enum: ['newRescue', 'caseUpdate', 'chat'], required: true },
  reportId: mongoose.Schema.Types.ObjectId,
  threadId: String,
  actorId: mongoose.Schema.Types.ObjectId,
  createdAt: { type: Date, required: true },
  dueAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  leaseUntil: Date,
  leaseId: String,
  attempts: { type: Number, default: 0 },
  completedAt: Date,
  doneDevices: { type: [String], default: [] },
}, { versionKey: false });

MobilePushEventSchema.index({ completedAt: 1, dueAt: 1, leaseUntil: 1 });
MobilePushEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.MobilePushEvent || mongoose.model('MobilePushEvent', MobilePushEventSchema);
