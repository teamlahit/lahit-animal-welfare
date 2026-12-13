import MobilePushDevice from '@/models/MobilePushDevice';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized, readJsonBody } from '@/lib/mobile-api';
import { mobilePushConfigured } from '@/lib/fcm';
import { pushCategories, scheduleMobilePush } from '@/lib/mobile-push';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const installationPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const tokenPattern = /^[A-Za-z0-9_.:-]{20,2048}$/;
const keys = Object.keys(pushCategories);
const emptyPreferences = Object.fromEntries(keys.map((key) => [key, false]));

function deviceView(device) {
  return mobileJson({
    success: true,
    data: {
      configured: mobilePushConfigured(),
      registered: !!device?.token,
      preferences: device?.preferences ?? emptyPreferences,
    },
  });
}

export async function GET(request, { params }) {
  try {
    if (process.env.LAHIT_MOBILE_STAGING !== '1') return mobileError('push_unavailable', 'Push notifications are only available on LAHIT staging.', 404);
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { installationId } = await params;
    if (!installationPattern.test(installationId)) return mobileError('invalid_device', 'Invalid device identifier.', 400);
    const device = await MobilePushDevice.findOne({
      _id: installationId, userId: auth.user._id, sessionId: auth.session._id,
    }).lean();
    scheduleMobilePush();
    return deviceView(device);
  } catch {
    return mobileServerError();
  }
}

export async function PUT(request, { params }) {
  try {
    if (process.env.LAHIT_MOBILE_STAGING !== '1') return mobileError('push_unavailable', 'Push notifications are only available on LAHIT staging.', 404);
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { installationId } = await params;
    if (!installationPattern.test(installationId)) return mobileError('invalid_device', 'Invalid device identifier.', 400);
    const body = await readJsonBody(request);
    const token = body?.token;
    if (!body || (token !== null && (typeof token !== 'string' || !tokenPattern.test(token))) ||
        !keys.every((key) => typeof body.preferences?.[key] === 'boolean')) {
      return mobileError('invalid_device', 'Check the notification preferences and device token.', 422);
    }
    if (body.accountId !== String(auth.user._id)) return mobileError('device_account_changed', 'The signed-in account changed.', 409);
    if (token && !mobilePushConfigured()) return mobileError('push_unavailable', 'Push notifications are not configured on this server.', 503);
    const preferences = Object.fromEntries(keys.map((key) => [key, body.preferences[key]]));
    await MobilePushDevice.init();
    const current = await MobilePushDevice.findById(installationId).lean();
    const sameRegistration = String(current?.sessionId) === String(auth.session._id) &&
      (current?.token ?? null) === token && keys.every((key) => current?.preferences?.[key] === preferences[key]);
    const changes = {
      userId: auth.user._id, sessionId: auth.session._id, preferences, expiresAt: auth.session.expiresAt,
      registeredAt: sameRegistration ? current.registeredAt : new Date(),
    };
    const hasEnabledCategory = keys.some((key) => preferences[key]);
    const update = token && hasEnabledCategory ? { $set: { ...changes, token } } : { $set: changes, $unset: { token: 1 } };
    const device = await MobilePushDevice.findByIdAndUpdate(installationId, update, { upsert: true, returnDocument: 'after' }).lean();
    scheduleMobilePush();
    return deviceView(device);
  } catch (error) {
    if (error?.code === 11000) return mobileError('device_conflict', 'This notification token is already registered on another device.', 409);
    return mobileServerError();
  }
}
