import connectDB from '@/lib/mongodb';
import { isResetToken, verifyResetOtp } from '@/lib/password-reset';
import { readRecoveryBody, recoveryResponse } from '@/lib/password-reset-request';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await readRecoveryBody(request);
    if (!isResetToken(body?.token) || typeof body.otp !== 'string' || !/^\d{6}$/.test(body.otp)) {
      return recoveryResponse({ success: false, error: 'A valid six-digit code is required.' }, 400);
    }

    await connectDB();
    const result = await verifyResetOtp(body.token, body.otp);
    if (!result.ok) return recoveryResponse({ success: false, error: result.error }, result.status);
    return recoveryResponse({ success: true, message: 'Code verified.' });
  } catch {
    return recoveryResponse({ success: false, error: 'The code could not be verified. Try again.' }, 500);
  }
}
