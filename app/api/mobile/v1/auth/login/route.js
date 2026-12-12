import bcrypt from 'bcryptjs';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';
import { clearMobileLoginAttempts, consumeMobileLoginAttempt, createMobileSession } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, readJsonBody } from '@/lib/mobile-api';
import { limitPublicIntake } from '@/lib/public-intake';

const INVALID_ACCOUNT_HASH = '$2b$12$V.TMey9QfyYtzi8DMofK2.3bfZwagqmWVXf9DGfkmMFEBh8kp5UhC';
const LOGIN_ATTEMPTS_PER_IP = 60;

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const body = await readJsonBody(request);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email) || !password || password.length > 1024) {
      return mobileError('invalid_request', 'Enter a valid email and password.', 400);
    }

    const retryAfter = await limitPublicIntake(request, 'mobile-login', null, LOGIN_ATTEMPTS_PER_IP);
    if (retryAfter) {
      return mobileError('rate_limited', 'Too many sign-in attempts. Try again later.', 429, {
        retryAfterSeconds: retryAfter,
      });
    }
    await connectDB();
    const attempt = await consumeMobileLoginAttempt(email);
    if (!attempt.allowed) {
      return mobileError('rate_limited', 'Too many sign-in attempts. Try again later.', 429, {
        retryAfterSeconds: attempt.retryAfterSeconds,
      });
    }

    const user = await User.findOne({ email }).select('+password');
    const passwordMatches = await bcrypt.compare(password, user?.password || INVALID_ACCOUNT_HASH);
    if (!user || !passwordMatches) {
      return mobileError('invalid_credentials', 'Email or password is incorrect.', 401);
    }
    await clearMobileLoginAttempts(attempt.keyHash);
    if (user.isActive === false) {
      return mobileError('account_unavailable', 'This account is not active.', 403);
    }
    if (!['admin', 'editor', 'volunteer'].includes(user.role)) {
      return mobileError('account_unavailable', 'This account cannot use the mobile app.', 403);
    }
    if (user.role === 'volunteer') {
      const approved = await Volunteer.exists({ email: user.email, status: 'approved' });
      if (!approved) return mobileError('account_unavailable', 'This volunteer account is not active.', 403);
    }

    const session = await createMobileSession(user);
    return mobileJson({ success: true, ...session }, 200);
  } catch {
    return mobileServerError();
  }
}
