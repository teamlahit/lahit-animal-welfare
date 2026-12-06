import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const databaseName = 'lahit_mobile_staging';
const origin = process.env.NEXT_PUBLIC_SITE_URL;
const databaseUri = process.env.MONGODB_URI;
const check = process.argv[2];

try {
  if (!['db', 'api'].includes(check)) {
    throw new Error('Run mobile-staging-check.mjs with db or api.');
  }

  if (check === 'db') {
    const database = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/lahit_mobile_staging(?:\?|$)/;
    if (process.env.LAHIT_MOBILE_STAGING !== '1' || !database.test(databaseUri ?? '')) {
      throw new Error('The database check requires the isolated staging environment.');
    }

    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 6000 });
    const db = mongoose.connection.db;
    if (db.databaseName !== databaseName) throw new Error('Unexpected database selected.');

    const reports = db.collection('rescuereports');
    const marker = randomUUID();
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const { insertedId } = await reports.insertOne({ stagingConnectivityProbe: marker }, { session });
      const visible = await reports.findOne({ _id: insertedId, stagingConnectivityProbe: marker }, { session });
      if (!visible) throw new Error('Staging test write was not visible in its transaction.');
      await session.abortTransaction();
      if (await reports.findOne({ _id: insertedId })) throw new Error('Staging test write was not rolled back.');
    } finally {
      if (session.inTransaction()) await session.abortTransaction();
      await session.endSession();
    }
    console.log('Staging MongoDB connection and transaction rollback verified.');
  } else {
    const target = new URL(origin ?? '');
    if (
      target.protocol !== 'https:' ||
      target.username || target.password ||
      /(?:^|\.)lahitanimalwelfaregroup\.com\.?$/i.test(target.hostname)
    ) throw new Error('The API check requires a separate staging HTTPS origin.');

    const response = await fetch(new URL('/api/mobile/v1/health/', target), {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Staging health endpoint returned HTTP ${response.status}.`);
    const payload = await response.json();
    if (payload.status !== 'ok' || payload.apiVersion !== 'v1') {
      throw new Error('Unexpected response from the staging health endpoint.');
    }
    console.log('Staging mobile API reachable over HTTPS.');
  }
} catch (error) {
  console.error('Staging check failed:', error.name);
  process.exitCode = 1;
} finally {
  if (check === 'db') await mongoose.disconnect();
}
