import { timingSafeEqual } from 'node:crypto';
import { mobilePushEnabled } from '@/lib/fcm';
import { drainMobilePush } from '@/lib/mobile-push';
import { mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from('Bearer ' + (secret ?? ''));
  const supplied = Buffer.from(request.headers.get('authorization') ?? '');
  if (!mobilePushEnabled() || !secret || supplied.length !== expected.length ||
      !timingSafeEqual(expected, supplied)) return mobileUnauthorized();
  try {
    await drainMobilePush();
    return mobileJson({ success: true });
  } catch {
    return mobileServerError();
  }
}
