import mongoose from 'mongoose';

const IdempotencyRecordSchema = new mongoose.Schema({
  actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  operation: { type: String, required: true, enum: ['report_create', 'report_update'] },
  keyHash: { type: String, required: true, minlength: 64, maxlength: 64 },
  requestHash: { type: String, required: true, minlength: 64, maxlength: 64 },
  resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  activityId: { type: mongoose.Schema.Types.ObjectId, ref: 'CaseActivity', default: null },
  expiresAt: { type: Date, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

IdempotencyRecordSchema.index({ actorUserId: 1, operation: 1, keyHash: 1 }, { unique: true });
IdempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', IdempotencyRecordSchema);
