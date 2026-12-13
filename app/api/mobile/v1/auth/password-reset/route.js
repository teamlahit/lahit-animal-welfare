import connectDB from '@/lib/mongodb';
import { completePasswordReset, isResetToken, verifyResetOtp } from '@/lib/password-reset';
import { readRecoveryBody, recoveryResponse, requestPasswordReset } from '@/lib/password-reset-request';
import { consumeMobileLoginAttempt } from '@/lib/mobile-auth';

export const dynamic = 'force-dynamic';

export function POST(request) {
  return requestPasswordReset(request, false, true);
}

export async function PUT(request) {
  try {
    const body = await readRecoveryBody(request);
    if (!isResetToken(body?.resetId) || typeof body.otp !== 'string' || !/^\d{6}$/.test(body.otp)) {
      return recoveryResponse({ success: false, error: 'Enter the six-digit code from your email.' }, 400);
    }
    if (typeof body.password !== 'string' || body.password.length < 8 || Buffer.byteLength(body.password) > 72) {
      return recoveryResponse({ success: false, error: 'Use at least 8 characters and at most 72 bytes.' }, 400);
    }

    await connectDB();
    const attempt = await consumeMobileLoginAttempt(`mobile-reset-code:${body.resetId}`, 5);
    if (!attempt.allowed) return recoveryResponse({ success: false, error: 'Too many attempts. Request a new code.' }, 429);
    const verified = await verifyResetOtp(body.resetId, body.otp, { requireCode: true });
    if (!verified.ok) return recoveryResponse({ success: false, error: 'That code is incorrect or expired. Try again or request a new code.' }, 400);
    const result = await completePasswordReset({ token: body.resetId, password: body.password });
    if (!result.ok) return recoveryResponse({ success: false, error: result.error }, result.status);
    return recoveryResponse({ success: true });
  } catch {
    return recoveryResponse({ success: false, error: 'Could not reset the password. Try again.' }, 500);
  }
}
