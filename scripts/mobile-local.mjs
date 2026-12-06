import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

const databaseUri = 'mongodb://127.0.0.1:27028/lahit_mobile_local?replicaSet=lahitMobileLocal&directConnection=true';
const siteUrl = 'http://localhost:3100';
const mode = process.argv[2];

if (mode === 'seed') {
  await seed().catch(() => {
    console.error('Could not seed the local mobile database. Check Docker and replica set readiness.');
    process.exitCode = 1;
  });
} else if (mode === 'dev' || mode === 'build') {
  const localEnvironment = {
    ...process.env,
    LAHIT_MOBILE_LOCAL: '1',
    MONGODB_URI: databaseUri,
    NEXTAUTH_URL: siteUrl,
    NEXTAUTH_URL_INTERNAL: siteUrl,
    NEXTAUTH_SECRET: randomBytes(32).toString('hex'),
    NEXT_PUBLIC_SITE_URL: siteUrl,
  };

  // Empty values take precedence over the website's existing .env file.
  for (const name of [
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM',
    'BREVO_SMTP_HOST', 'BREVO_SMTP_PORT', 'BREVO_SMTP_SECURE', 'BREVO_SMTP_USER',
    'BREVO_SMTP_PASSWORD', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL', 'BREVO_SENDER_NAME',
    'EMAIL_FROM', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET',
  ]) {
    localEnvironment[name] = '';
  }

  const options = mode === 'dev' ? ['--hostname', '0.0.0.0', '--port', '3100'] : [];
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', mode, ...options], {
    env: localEnvironment,
    stdio: 'inherit',
  });

  child.once('exit', (code) => { process.exitCode = code ?? 1; });
} else {
  console.error('Usage: node scripts/mobile-local.mjs dev|seed|build');
  process.exitCode = 1;
}

async function seed() {
  const password = process.env.LAHIT_MOBILE_LOCAL_PASSWORD;
  if (!password || password.length < 12) {
    console.error('Set LAHIT_MOBILE_LOCAL_PASSWORD to a local test password of at least 12 characters.');
    process.exitCode = 1;
    return;
  }

  const [{ default: mongoose }, { default: bcrypt }, { default: User }, { default: Volunteer },
    { default: RescueReport }] = await Promise.all([
    import('mongoose'), import('bcryptjs'), import('../models/User.js'),
    import('../models/Volunteer.js'), import('../models/RescueReport.js'),
  ]);

  const accounts = [
    { name: 'Pilot Admin', email: 'admin@lahit-mobile.test', role: 'admin' },
    { name: 'Pilot Volunteer One', email: 'volunteer-one@lahit-mobile.test', role: 'volunteer' },
    { name: 'Pilot Volunteer Two', email: 'volunteer-two@lahit-mobile.test', role: 'volunteer' },
  ];

  try {
    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 5000 });
    const passwordHash = await bcrypt.hash(password, 12);
    await Promise.all([User.init(), Volunteer.init(), RescueReport.init()]);

    await mongoose.connection.transaction(async (session) => {
      for (const account of accounts) {
        const options = { session, upsert: true, runValidators: true };
        await User.updateOne({ email: account.email }, {
          $setOnInsert: { ...account, password: passwordHash },
        }, options);

        if (account.role === 'volunteer') {
          await Volunteer.updateOne({ email: account.email }, {
            $setOnInsert: {
              name: account.name,
              email: account.email,
              phone: '+12025550101',
              location: 'Synthetic test area',
              interest: ['Rescue'],
              status: 'approved',
            },
          }, options);
        }
      }

      const volunteerOne = await User.findOne({ email: 'volunteer-one@lahit-mobile.test' })
        .select('_id')
        .session(session);

      for (const [id, status] of [
        ['680000000000000000000001', 'new'],
        ['680000000000000000000002', 'dispatched'],
      ]) {
        await RescueReport.updateOne({ _id: id }, {
          $setOnInsert: {
            reporterName: 'Synthetic Reporter',
            reporterEmail: 'reporter@lahit-mobile.test',
            phone: '+12025550102',
            animalType: 'Dog',
            location: 'Synthetic test landmark',
            description: 'Example rescue report for mobile pilot development.',
            status,
          },
          $set: {
            assignedVolunteerId: id === '680000000000000000000002' ? volunteerOne?._id ?? null : null,
          },
        }, { session, upsert: true, runValidators: true });
      }
    });

    console.log('Local mobile fixtures ready. Existing fixture passwords stay in place.');
    for (const { email } of accounts) console.log(email);
  } finally {
    await mongoose.disconnect();
  }
}
