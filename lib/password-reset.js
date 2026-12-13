import { createHash, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import ResetToken from '@/models/ResetToken';
import User from '@/models/User';
import { passwordResetEmail } from '@/lib/email-templates';
import { sendMail } from '@/lib/mailer';

const PASSWORD_RESET_TTL = 15 * 60 * 1000;
const INVITE_TTL = 48 * 60 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export function isResetToken(token) {
  return typeof token === 'string' && token.length === 64 && /^[a-f0-9]+$/.test(token);
}

function hashResetToken(token) {
  return `sha256:${createHash('sha256').update(token).digest('hex')}`;
}

export async function createResetToken({ email, purpose = 'password_reset', token = randomBytes(32).toString('hex') }) {
  const isPasswordReset = purpose === 'password_reset';
  const otp = isPasswordReset ? String(randomInt(100000, 1000000)) : null;
  const expiresAt = new Date(Date.now() + (isPasswordReset ? PASSWORD_RESET_TTL : INVITE_TTL));

  await ResetToken.create({
    email: email.toLowerCase().trim(),
    token: hashResetToken(token),
    ...(otp ? { otpHash: await bcrypt.hash(otp, 10) } : {}),
    purpose,
    expiresAt,
  });

  return { token, otp, expiresAt };
}

export async function sendPasswordResetEmail({ user, link, otp }) {
  return sendMail({
    to: user.email,
    ...passwordResetEmail({ name: user.name, link, otp }),
  });
}

function activeToken(token) {
  // Active links issued before hashing can complete before their existing expiry.
  return { token: { $in: [hashResetToken(token), token] }, used: false, expiresAt: { $gt: new Date() } };
}

export async function findValidResetToken(token) {
  if (!isResetToken(token)) return null;
  return ResetToken.findOne(activeToken(token)).select('+otpHash');
}

export async function verifyResetOtp(token, otp, { requireCode = false } = {}) {
  const invalid = { ok: false, status: 400, error: 'This reset code is invalid or has expired.' };
  const resetToken = await findValidResetToken(token);
  if (!resetToken || (requireCode && resetToken.purpose !== 'password_reset')) {
    if (requireCode) await bcrypt.compare(otp, '$2b$10$a.BXTYtwTfjfnfeOLynFj.QO6f8ylb9lX4mBMJO5uM0/wsm2n2WEW');
    return invalid;
  }
  if (resetToken.purpose === 'invite') return { ok: true, alreadyVerified: true };
  if (!resetToken.otpHash) return invalid;
  if (resetToken.otpVerified) {
    const valid = !requireCode || await bcrypt.compare(otp, resetToken.otpHash);
    return valid ? { ok: true, alreadyVerified: true } : invalid;
  }

  const reserved = await ResetToken.findOneAndUpdate(
    {
      ...activeToken(token),
      otpVerified: { $ne: true },
      $or: [{ otpAttempts: { $lt: MAX_OTP_ATTEMPTS } }, { otpAttempts: { $exists: false } }],
    },
    { $inc: { otpAttempts: 1 } },
  );
  if (!reserved) {
    const latest = await findValidResetToken(token);
    if (!latest) return invalid;
    if (latest.otpVerified) {
      const valid = !requireCode || await bcrypt.compare(otp, resetToken.otpHash);
      return valid ? { ok: true, alreadyVerified: true } : invalid;
    }
    return { ok: false, status: 429, error: 'Too many incorrect codes. Please request a new one.' };
  }

  const matches = await bcrypt.compare(otp, resetToken.otpHash);
  if (!matches) {
    return { ok: false, status: 400, error: 'The verification code is incorrect.' };
  }

  const result = await ResetToken.updateOne(activeToken(token), { $set: { otpVerified: true } });
  return result.matchedCount ? { ok: true } : invalid;
}

export async function completePasswordReset({ token, password }) {
  const invalid = { ok: false, status: 400, error: 'This reset link is invalid or has expired.' };
  const resetToken = await findValidResetToken(token);
  if (!resetToken) return invalid;
  if (resetToken.purpose !== 'invite' && (!resetToken.otpHash || !resetToken.otpVerified)) {
    return { ok: false, status: 400, error: 'Verify the code sent to your email first.' };
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const user = await User.findOne({ email: resetToken.email }, '_id mobileSessionVersion').session(session);
      if (!user) return { ok: false, status: 400, error: 'No account exists for this link.' };

      const claimed = await ResetToken.updateOne(activeToken(token), { $set: { used: true } }, { session });
      if (!claimed.modifiedCount) return invalid;

      await User.updateOne(
        { _id: user._id },
        { $set: { password: hashedPassword, mobileSessionVersion: (user.mobileSessionVersion || 0) + 1 } },
        { session },
      );
      await ResetToken.updateMany({ email: resetToken.email, used: false }, { $set: { used: true } }, { session });
      return { ok: true };
    });
  } finally {
    await session.endSession();
  }
}
