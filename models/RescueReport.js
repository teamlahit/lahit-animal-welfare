import mongoose from 'mongoose';

export const RESCUE_STATUS_TRANSITIONS = {
  new: ['reviewing', 'resolved', 'dismissed', 'duplicate'],
  reviewing: ['resolved', 'dismissed', 'duplicate'],
  // Existing in-progress records can finish without keeping this stage in
  // the new workflow.
  dispatched: ['resolved', 'dismissed', 'duplicate'],
  resolved: [],
  dismissed: [],
  duplicate: [],
};

const RescueReportSchema = new mongoose.Schema({
  reporterName: { type: String, required: true, trim: true },
  reporterEmail: { type: String, trim: true, lowercase: true, default: '' },
  phone: { type: String, required: true, trim: true },
  animalType: {
    type: String,
    enum: ['Dog', 'Cat', 'Cow', 'Bird', 'Other'],
    default: 'Other',
  },
  location: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  image: { type: String, default: '' },
  assignedVolunteerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true,
  },
  status: {
    type: String,
    enum: ['new', 'reviewing', 'dispatched', 'resolved', 'dismissed', 'duplicate'],
    default: 'new',
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

RescueReportSchema.index({ reporterEmail: 1, createdAt: -1 });
RescueReportSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.RescueReport || mongoose.model('RescueReport', RescueReportSchema);
