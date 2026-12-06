import mongoose from 'mongoose';

const { Schema } = mongoose;

const CaseActivitySchema = new Schema({
  reportId: { type: Schema.Types.ObjectId, ref: 'RescueReport', required: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorName: { type: String, trim: true, maxlength: 160, default: 'Public submission' },
  actorRole: { type: String, enum: ['admin', 'editor', 'volunteer', 'public'], required: true },
  type: {
    type: String,
    enum: [
      'report_created',
      'review_started',
      'assigned',
      'reassigned',
      'offer_accepted',
      'offer_declined',
      'note_added',
      'milestone_added',
      'resolved',
      'dismissed',
      'duplicate_marked',
      'duplicate_linked',
    ],
    required: true,
  },
  audience: { type: String, enum: ['staff', 'case_team'], default: 'staff', required: true },
  assignmentId: { type: String, default: null },
  volunteerUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  previousStatus: { type: String, default: null },
  nextStatus: { type: String, default: null },
  canonicalReportId: { type: Schema.Types.ObjectId, ref: 'RescueReport', default: null },
  reason: { type: String, trim: true, maxlength: 1000, default: '' },
  note: { type: String, trim: true, maxlength: 5000, default: '' },
  milestone: {
    type: String,
    enum: ['on_scene', 'in_care', 'treatment_update', 'transport', 'other', null],
    default: null,
  },
  assetIds: { type: [String], default: [] },
  revision: { type: Number, min: 0, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

CaseActivitySchema.index({ reportId: 1, createdAt: -1, _id: -1 });
CaseActivitySchema.index({ volunteerUserId: 1, createdAt: -1 });

export default mongoose.models.CaseActivity || mongoose.model('CaseActivity', CaseActivitySchema);
