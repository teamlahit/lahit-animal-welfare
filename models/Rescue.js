import mongoose from 'mongoose';

const RescueSchema = new mongoose.Schema({
  name: {
    type: String,
    default: '',
  },
  type: {
    type: String,
    enum: ['Dog', 'Cat', 'Cow', 'Bird', 'Monkey', 'Other', ''],
    default: '',
  },
  location: {
    type: String,
    default: '',
  },
  beforeImage: {
    type: String,
    default: '',
  },
  afterImage: {
    type: String,
    default: '',
  },
  story: {
    type: String,
    default: '',
  },
  date: {
    type: String,
    default: '',
  },
  published: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

RescueSchema.index({ published: 1, createdAt: -1 });

const cachedRescueSchema = mongoose.models.Rescue?.schema;
if (cachedRescueSchema && (
  cachedRescueSchema.path('name')?.isRequired ||
  !cachedRescueSchema.path('type')?.enumValues?.includes('Monkey') ||
  cachedRescueSchema.path('published')?.defaultValue !== false
)) {
  delete mongoose.models.Rescue;
}

export default mongoose.models.Rescue || mongoose.model('Rescue', RescueSchema);
