import connectDB from '@/lib/mongodb';
import { findValidResetToken, isResetToken } from '@/lib/password-reset';
import { recoveryResponse } from '@/lib/password-reset-request';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');
    if (!isResetToken(token)) {
      return recoveryResponse({ success: false, valid: false, error: 'A valid reset token is required' }, 400);
    }
    await connectDB();
    const doc = await findValidResetToken(token);
    if (!doc) {
      return recoveryResponse({ success: true, valid: false });
    }
    return recoveryResponse({
      success: true,
      valid: true,
      email: doc.email,
      requiresOtp: doc.purpose !== 'invite',
      otpVerified: Boolean(doc.otpVerified),
    });
  } catch {
    return recoveryResponse({ success: false, valid: false, error: 'The link could not be checked. Try again.' }, 500);
  }
}

export async function POST(request) {
  return GET(request);
}
