import mongoose from 'mongoose';

const { Schema } = mongoose;

const CurrentAssignmentSchema = new Schema({
  id: { type: String, required: true },
  volunteerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  assignedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['offered', 'accepted', 'declined', 'ended'], required: true },
  offeredAt: { type: Date, required: true },
  respondedAt: { type: Date, default: null },
  endedAt: { type: Date, default: null },
}, { _id: false });

const GeoPointSchema = new Schema({
  type: { type: String, enum: ['Point'], required: true },
  coordinates: {
    type: [Number],
    required: true,
    validate: {
      validator: (coordinates) => coordinates.length === 2 &&
        coordinates[0] >= -180 && coordinates[0] <= 180 &&
        coordinates[1] >= -90 && coordinates[1] <= 90,
      message: 'Coordinates must be [longitude, latitude].',
    },
  },
}, { _id: false });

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
  source: { type: String, enum: ['website', 'mobile', 'candidate', 'legacy'], default: 'legacy' },
  submittedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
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
  evidenceAssetIds: { type: [String], default: [] },
  assignedVolunteerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true,
  },
  assignment: { type: CurrentAssignmentSchema, default: null },
  revision: { type: Number, min: 0, default: 0 },
  locationCoordinates: { type: GeoPointSchema, default: undefined },
  duplicateOf: { type: Schema.Types.ObjectId, ref: 'RescueReport', default: null },
  archivedAt: { type: Date, default: null },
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
RescueReportSchema.index({ assignedVolunteerId: 1, status: 1, createdAt: -1 });
RescueReportSchema.index({ duplicateOf: 1 });

export default mongoose.models.RescueReport || mongoose.model('RescueReport', RescueReportSchema);
