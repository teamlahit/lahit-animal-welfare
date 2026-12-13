import { after } from 'next/server';
import { randomBytes } from 'node:crypto';
import { readBoundedBody } from '@/lib/bounded-body';
import connectDB from '@/lib/mongodb';
import { isMailConfigured } from '@/lib/mailer';
import { createResetToken, sendPasswordResetEmail } from '@/lib/password-reset';
import { limitPublicIntake } from '@/lib/public-intake';
import { SITE_URL } from '@/lib/site';
import User from '@/models/User';

const RECOVERY_BODY_LIMIT = 4096;

export function recoveryResponse(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function readRecoveryBody(request) {
  try {
    const raw = await readBoundedBody(request, RECOVERY_BODY_LIMIT);
    return JSON.parse(raw.toString('utf8'));
  } catch {
    return null;
  }
}

export async function requestPasswordReset(request, volunteerOnly = false, mobile = false) {
  try {
    const body = await readRecoveryBody(request);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return recoveryResponse({ success: false, error: 'A valid email is required' }, 400);
    }

    const retryAfter = await limitPublicIntake(request, 'password-reset', email);
    if (retryAfter) {
      return recoveryResponse(
        { success: false, error: 'Too many reset requests. Try again later.' },
        429,
        { 'Retry-After': String(retryAfter) },
      );
    }

    const development = process.env.NODE_ENV === 'development' && !process.env.VERCEL;
    const discloseTestCode = development && !isMailConfigured();
    const baseUrl = (process.env.NEXTAUTH_URL || (development ? new URL(request.url).origin : SITE_URL)).replace(/\/$/, '');
    const resetId = mobile ? randomBytes(32).toString('hex') : undefined;
    const response = { success: true, message: 'If an account exists for that email, a reset code has been sent.', ...(mobile ? { resetId } : {}) };
    const issueReset = async () => {
      await connectDB();
      const user = await User.findOne(volunteerOnly ? { email, role: 'volunteer' } : { email });
      if (!user) return;
      const { token, otp } = await createResetToken({ email: user.email, token: resetId });
      const path = user.role === 'volunteer' ? '/candidate/reset' : '/admin/reset';
      const resetPath = `${path}?token=${token}`;
      if (discloseTestCode) {
        if (!mobile) response.resetLink = resetPath;
        response.resetOtp = otp;
      } else {
        await sendPasswordResetEmail({ user, link: mobile ? undefined : `${baseUrl}${resetPath}`, otp });
      }
    };

    if (discloseTestCode) await issueReset();
    else after(issueReset);
    return recoveryResponse(response);
  } catch {
    return recoveryResponse({ success: false, error: 'The reset could not be requested. Try again later.' }, 500);
  }
}
