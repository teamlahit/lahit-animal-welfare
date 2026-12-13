import { createHash, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import ResetToken from '@/models/ResetToken';
import User from '@/models/User';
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

export async function createResetToken({ email, purpose = 'password_reset' }) {
  const isPasswordReset = purpose === 'password_reset';
  const token = randomBytes(32).toString('hex');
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
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  ));
  return sendMail({
    to: user.email,
    subject: 'LAHIT password reset code',
    text: `Hello ${user.name},\n\nYour LAHIT password reset code is ${otp}. It expires in 15 minutes.\n\nYou can also open this link: ${link}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<p>Hello ${escapeHtml(user.name)},</p><p>Your LAHIT password reset code is <strong>${otp}</strong>. It expires in 15 minutes.</p><p><a href="${escapeHtml(link)}">Open the password reset page</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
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

export async function verifyResetOtp(token, otp) {
  const invalid = { ok: false, status: 400, error: 'This reset code is invalid or has expired.' };
  const resetToken = await findValidResetToken(token);
  if (!resetToken) return invalid;
  if (resetToken.purpose === 'invite' || resetToken.otpVerified) return { ok: true, alreadyVerified: true };
  if (!resetToken.otpHash) return invalid;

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
    if (latest.otpVerified) return { ok: true, alreadyVerified: true };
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
      return { ok: true };
    });
  } finally {
    await session.endSession();
  }
}
