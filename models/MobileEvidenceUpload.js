import mongoose from 'mongoose';

const MobileEvidenceUploadSchema = new mongoose.Schema({
  assetId: { type: String, required: true, unique: true },
  ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  purpose: { type: String, enum: ['report_evidence', 'case_update'], required: true },
  draftId: { type: String, default: null },
  reportId: { type: mongoose.Schema.Types.ObjectId, ref: 'RescueReport', default: null, index: true },
  assignmentId: { type: String, default: null },
  publicId: { type: String, required: true, unique: true },
  status: { type: String, enum: ['reserved', 'completed', 'attached'], default: 'reserved', index: true },
  format: { type: String, default: null },
  bytes: { type: Number, default: null },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 60 * 1000) },
}, { timestamps: true });

MobileEvidenceUploadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
MobileEvidenceUploadSchema.index({ ownerUserId: 1, purpose: 1, draftId: 1, status: 1 });

export default mongoose.models.MobileEvidenceUpload || mongoose.model('MobileEvidenceUpload', MobileEvidenceUploadSchema);
