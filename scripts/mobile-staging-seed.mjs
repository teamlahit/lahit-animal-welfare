import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const databaseName = 'lahit_mobile_staging';
const databaseUri = process.env.MONGODB_URI ?? '';
const seedPassword = process.env.LAHIT_MOBILE_STAGING_SEED_PASSWORD;
const databaseUriPattern = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/lahit_mobile_staging(?:\?[^#]*)?$/;

if (process.env.LAHIT_MOBILE_STAGING !== '1' || !databaseUriPattern.test(databaseUri)) {
  console.error('Refusing to seed: set LAHIT_MOBILE_STAGING=1 and use the lahit_mobile_staging database URI.');
  process.exit(1);
}

if (!seedPassword || seedPassword.length < 14) {
  console.error('Set LAHIT_MOBILE_STAGING_SEED_PASSWORD to a private password of at least 14 characters.');
  process.exit(1);
}

const [{ default: User }, { default: Volunteer }, { default: RescueReport }] = await Promise.all([
  import('../models/User.js'),
  import('../models/Volunteer.js'),
  import('../models/RescueReport.js'),
]);

const accounts = [
  { name: 'Staging Admin', email: 'admin@lahit-mobile.test', role: 'admin' },
  { name: 'Staging Co-admin', email: 'co-admin@lahit-mobile.test', role: 'editor', mobileCapabilities: ['cases:dispatch', 'volunteers:manage'] },
  { name: 'Staging Limited Co-admin', email: 'limited-co-admin@lahit-mobile.test', role: 'editor', mobileCapabilities: ['volunteers:manage'] },
  { name: 'Staging Volunteer One', email: 'volunteer-one@lahit-mobile.test', role: 'volunteer' },
  { name: 'Staging Volunteer Two', email: 'volunteer-two@lahit-mobile.test', role: 'volunteer' },
];

const reports = [
  {
    _id: new mongoose.Types.ObjectId('680000000000000000000001'),
    reporterName: 'Synthetic Staging Reporter',
    reporterEmail: 'reporter@lahit-mobile.test',
    phone: '+12025550102',
    animalType: 'Dog',
    location: 'Synthetic staging landmark A',
    description: 'SYNTHETIC STAGING CASE. This is not a real rescue request.',
    status: 'new',
  },
  {
    _id: new mongoose.Types.ObjectId('680000000000000000000002'),
    reporterName: 'Synthetic Legacy Reporter',
    reporterEmail: 'legacy-reporter@lahit-mobile.test',
    phone: '+12025550103',
    animalType: 'Cat',
    location: 'Synthetic staging landmark B',
    description: 'SYNTHETIC LEGACY CASE. This is not a real rescue request.',
    status: 'dispatched',
    assignedVolunteerEmail: 'volunteer-one@lahit-mobile.test',
  },
];

try {
  await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 8000 });
  if (mongoose.connection.db.databaseName !== databaseName) {
    throw new Error('Connected to an unexpected database.');
  }

  await Promise.all([User.init(), Volunteer.init(), RescueReport.init()]);
  const passwordHash = await bcrypt.hash(seedPassword, 12);

  await mongoose.connection.transaction(async (session) => {
    for (const account of accounts) {
      const { mobileCapabilities, ...accountFields } = account;
      await User.updateOne(
        { email: account.email },
        {
          $setOnInsert: { ...accountFields, password: passwordHash },
          ...(mobileCapabilities ? { $set: { mobileCapabilities } } : {}),
        },
        { upsert: true, runValidators: true, session },
      );

      if (account.role === 'volunteer') {
        await Volunteer.updateOne(
          { email: account.email },
          {
            $setOnInsert: {
              name: account.name,
              email: account.email,
              phone: '+12025550101',
              location: 'Synthetic staging area',
              interest: ['Rescue'],
              message: 'Synthetic Phase 0 fixture. Not a real volunteer application.',
              status: 'approved',
            },
          },
          { upsert: true, runValidators: true, session },
        );
      }
    }

    for (const report of reports) {
      const { assignedVolunteerEmail: _legacyAssignedVolunteerEmail, ...reportFields } = report;
      await RescueReport.updateOne(
        { _id: report._id },
        {
          $setOnInsert: reportFields,
          $set: { assignedVolunteerId: null, assignment: null },
        },
        { upsert: true, runValidators: true, session },
      );
    }
  });

  console.log(`Staging fixtures ready in ${databaseName}: one admin, two co-admins, two volunteers, and two synthetic reports.`);
  console.log('Seeded account passwords are set only when the accounts are first created.');
} catch (error) {
  const message = String(error?.message || 'Unknown database error').replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted database URI]');
  console.error(`Staging seed failed: ${error.name}: ${message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
