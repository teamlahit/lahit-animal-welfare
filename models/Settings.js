import mongoose from 'mongoose';
const SettingsSchema = new mongoose.Schema({
  siteName: { type: String, default: 'LAHIT - Animal Welfare' },
  siteDescription: { type: String, default: 'Helping animals in Uttarakhand' },
  contactEmail: { type: String, default: 'teamlahit@gmail.com' },
  contactPhone: { type: String, default: '' },
  address: { type: String, default: 'Uttarkashi, Uttarakhand, India' },
  facebook: { type: String, default: '' },
  instagram: { type: String, default: '' },
  youtube: { type: String, default: '' },
  maintenanceMode: { type: Boolean, default: false },
  
  // Donation settings
  upiId: { type: String, default: '' },
  bankAccountName: { type: String, default: 'LAHIT Animal Welfare' },
  bankAccountNumber: { type: String, default: '' },
  bankIfscCode: { type: String, default: '' },
  bankName: { type: String, default: '' },
  bankBranch: { type: String, default: '' },
  
  // Donation tiers
  donationTiers: { type: Array, default: [] },
  
  // Instagram posts
  instagramPosts: { type: Array, default: []},

  // Homepage hero carousel images (undefined keeps the original site defaults)
  heroImages: { type: Array, default: undefined },

  // Uploaded replacements for images bundled with the site
  siteAssetOverrides: { type: Array, default: [] },
  
  // Rescue locations
  rescueLocations: { type: Array, default: [] },
  
  // Volunteer activities
  volunteerActivities: { type: Array, default: [
    'Animal Rescue Operations',
    'Daily Feeding Drives',
    'Medical Assistance',
    'Adoption Events',
    'Community Awareness',
    'Foster Care'
  ]},
  
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.Settings || mongoose.model('Settings', SettingsSchema);
