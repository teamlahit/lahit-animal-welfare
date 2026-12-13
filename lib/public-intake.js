import { isIP } from 'node:net';
import { consumeMobileLoginAttempt } from '@/lib/mobile-auth';

export async function limitPublicIntake(request, scope, contact, ipLimit) {
  const forwarded = process.env.VERCEL === '1' ? request.headers.get('x-vercel-forwarded-for') : '';
  const ip = forwarded?.split(',')[0].trim();
  if (isIP(ip || '')) {
    const limit = await consumeMobileLoginAttempt(`public:${scope}:ip:${ip}`, ipLimit);
    if (!limit.allowed) return limit.retryAfterSeconds;
  }
  if (contact) {
    const limit = await consumeMobileLoginAttempt(`public:${scope}:contact:${contact}`);
    if (!limit.allowed) return limit.retryAfterSeconds;
  }
  return 0;
}
