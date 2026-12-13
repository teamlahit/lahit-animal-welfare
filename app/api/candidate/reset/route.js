import connectDB from '@/lib/mongodb';
import { completePasswordReset, isResetToken } from '@/lib/password-reset';
import { readRecoveryBody, recoveryResponse } from '@/lib/password-reset-request';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await readRecoveryBody(request);
    if (!isResetToken(body?.token)) {
      return recoveryResponse({ success: false, error: 'A valid reset token is required' }, 400);
    }
    if (typeof body.password !== 'string' || body.password.length < 6 || Buffer.byteLength(body.password) > 72) {
      return recoveryResponse({ success: false, error: 'Choose a password of at least 6 characters and at most 72 bytes.' }, 400);
    }

    await connectDB();
    const result = await completePasswordReset({ token: body.token, password: body.password });
    if (!result.ok) return recoveryResponse({ success: false, error: result.error }, result.status);
    return recoveryResponse({ success: true, message: 'Password set. You can now log in.' });
  } catch {
    return recoveryResponse({ success: false, error: 'The password could not be set. Try again.' }, 500);
  }
}
