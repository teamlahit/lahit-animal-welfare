import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import MobileSession from '@/models/MobileSession';
import MobileLoginAttempt from '@/models/MobileLoginAttempt';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';

const ACCESS_TOKEN_TTL_SECONDS = 10 * 60;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PREVIOUS_REFRESH_GRACE_MS = 5 * 60 * 1000;
const TOKEN_ISSUER = 'lahit-mobile';
const TOKEN_AUDIENCE = 'lahit-connect';
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

function signingKey() {
  const secret = process.env.LAHIT_MOBILE_SESSION_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('Mobile session signing is not configured.');
  return createHmac('sha256', secret).update('lahit-mobile-access-token-v1').digest();
}

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

function signAccessToken(payload) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  const unsigned = `${header}.${body}`;
  const signature = createHmac('sha256', signingKey()).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

function parseAccessToken(token) {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;
    const expected = createHmac('sha256', signingKey()).update(`${parts[0]}.${parts[1]}`).digest();
    const received = Buffer.from(parts[2], 'base64url');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== TOKEN_ISSUER || payload.aud !== TOKEN_AUDIENCE || payload.typ !== 'access' ||
        !payload.sub || !payload.sid || !Number.isInteger(payload.exp) || payload.exp <= now ||
        !Number.isInteger(payload.iat) || payload.iat > now + 60) return null;
    return payload;
  } catch {
    return null;
  }
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function loginAttemptKey(email) {
  return createHash('sha256').update(email.toLowerCase().trim()).digest('hex');
}

export async function consumeMobileLoginAttempt(email, maximumAttempts = MAX_LOGIN_ATTEMPTS) {
  await connectDB();
  await MobileLoginAttempt.init();
  const keyHash = loginAttemptKey(email);
  const now = new Date();
  const existingBlock = await MobileLoginAttempt.findOne({ keyHash, blockedUntil: { $gt: now } })
    .select('blockedUntil')
    .lean();
  if (existingBlock) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((existingBlock.blockedUntil - now) / 1000)) };
  }

  const windowExpired = {
    $or: [
      { $eq: [{ $type: '$windowStartedAt' }, 'missing'] },
      { $lte: ['$windowStartedAt', new Date(now.getTime() - LOGIN_WINDOW_MS)] },
    ],
  };
  const lockUntil = new Date(now.getTime() + LOGIN_LOCK_MS);
  const result = await MobileLoginAttempt.collection.findOneAndUpdate(
    { keyHash },
    [
      {
        $set: {
          keyHash,
          windowStartedAt: { $cond: [windowExpired, now, '$windowStartedAt'] },
          attempts: { $cond: [windowExpired, 1, { $add: [{ $ifNull: ['$attempts', 0] }, 1] }] },
          blockedUntil: { $cond: [windowExpired, null, '$blockedUntil'] },
          expiresAt: { $cond: [windowExpired, lockUntil, { $ifNull: ['$expiresAt', lockUntil] }] },
        },
      },
      {
        $set: {
          blockedUntil: {
            $cond: [
              { $and: [{ $gt: ['$attempts', maximumAttempts] }, { $eq: [{ $ifNull: ['$blockedUntil', null] }, null] }] },
              lockUntil,
              '$blockedUntil',
            ],
          },
          expiresAt: {
            $cond: [
              { $and: [{ $gt: ['$attempts', maximumAttempts] }, { $eq: [{ $ifNull: ['$blockedUntil', null] }, null] }] },
              new Date(now.getTime() + LOGIN_WINDOW_MS + LOGIN_LOCK_MS),
              '$expiresAt',
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: 'after' },
  );
  const record = result?.value ?? result;
  const blockedUntil = record?.blockedUntil ? new Date(record.blockedUntil) : null;
  if (blockedUntil && blockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1000)) };
  }
  return { allowed: true, keyHash };
}

export async function clearMobileLoginAttempts(keyHash) {
  if (!keyHash) return;
  await connectDB();
  await MobileLoginAttempt.deleteOne({ keyHash });
}

export function parseRefreshToken(token) {
  if (typeof token !== 'string' || token.length > 256) return null;
  const [sessionId, secret, ...extra] = token.split('.');
  if (extra.length || !mongoose.isValidObjectId(sessionId) || !/^[A-Za-z0-9_-]{40,64}$/.test(secret || '')) return null;
  return { sessionId, hash: hashRefreshToken(token) };
}

function refreshTokenFor(sessionId) {
  return `${sessionId}.${randomBytes(32).toString('base64url')}`;
}

export function publicMobileUser(user) {
  const staff = user.role === 'admin' || user.role === 'editor';
  const roleCapabilities = staff ? ['reports:read:inbox'] : ['reports:read:open', 'reports:update:open'];
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    capabilities: [...new Set([...roleCapabilities, ...(user.mobileCapabilities || [])])],
  };
}

async function isAccountActive(user) {
  if (user.isActive === false) return false;
  if (user.role === 'admin' || user.role === 'editor') return true;
  if (user.role !== 'volunteer') return false;
  const volunteer = await Volunteer.exists({ email: user.email.toLowerCase(), status: 'approved' });
  return Boolean(volunteer);
}

export async function createMobileSession(user) {
  const now = new Date();
  const sessionId = new mongoose.Types.ObjectId();
  const refreshToken = refreshTokenFor(sessionId.toString());
  await MobileSession.create({
    _id: sessionId,
    userId: user._id,
    userSessionVersion: user.mobileSessionVersion || 0,
    refreshTokenHash: hashRefreshToken(refreshToken),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    lastUsedAt: now,
  });
  return {
    accessToken: signAccessToken({
      iss: TOKEN_ISSUER,
      aud: TOKEN_AUDIENCE,
      typ: 'access',
      sub: user._id.toString(),
      sid: sessionId.toString(),
      role: user.role,
      iat: Math.floor(now.getTime() / 1000),
      exp: Math.floor(now.getTime() / 1000) + ACCESS_TOKEN_TTL_SECONDS,
    }),
    refreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    sessionExpiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
    user: publicMobileUser(user),
  };
}

export async function rotateMobileSession(refreshToken) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return null;
  await connectDB();
  const now = new Date();
  const session = await MobileSession.findById(parsed.sessionId).select('+refreshTokenHash +previousRefreshTokenHash');
  if (!session || session.revokedAt || session.expiresAt <= now) return null;

  if (session.refreshTokenHash !== parsed.hash) {
    if (session.previousRefreshTokenHash === parsed.hash &&
        session.previousRefreshExpiresAt && session.previousRefreshExpiresAt > now) {
      await MobileSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: now } });
    }
    return null;
  }

  const user = await User.findById(session.userId);
  if (!user || session.userSessionVersion !== (user.mobileSessionVersion || 0) ||
      !(await isAccountActive(user))) {
    await MobileSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: now } });
    return null;
  }

  const nextRefreshToken = refreshTokenFor(session._id.toString());
  const nextHash = hashRefreshToken(nextRefreshToken);
  const updated = await MobileSession.findOneAndUpdate(
    { _id: session._id, refreshTokenHash: parsed.hash, revokedAt: null, expiresAt: { $gt: now } },
    {
      $set: {
        refreshTokenHash: nextHash,
        previousRefreshTokenHash: parsed.hash,
        previousRefreshExpiresAt: new Date(now.getTime() + PREVIOUS_REFRESH_GRACE_MS),
        lastUsedAt: now,
      },
    },
    { new: true },
  );
  if (!updated) {
    const latest = await MobileSession.findById(session._id)
      .select('+refreshTokenHash +previousRefreshTokenHash');
    if (latest?.previousRefreshTokenHash === parsed.hash &&
        latest.previousRefreshExpiresAt && latest.previousRefreshExpiresAt > now) {
      await MobileSession.updateOne({ _id: session._id, revokedAt: null }, { $set: { revokedAt: now } });
    }
    return null;
  }

  return {
    accessToken: signAccessToken({
      iss: TOKEN_ISSUER,
      aud: TOKEN_AUDIENCE,
      typ: 'access',
      sub: user._id.toString(),
      sid: session._id.toString(),
      role: user.role,
      iat: Math.floor(now.getTime() / 1000),
      exp: Math.floor(now.getTime() / 1000) + ACCESS_TOKEN_TTL_SECONDS,
    }),
    refreshToken: nextRefreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    sessionExpiresAt: session.expiresAt.toISOString(),
    user: publicMobileUser(user),
  };
}

export async function revokeMobileSessionWithRefreshToken(refreshToken) {
  const parsed = parseRefreshToken(refreshToken);
  if (!parsed) return;
  await connectDB();
  const now = new Date();
  await MobileSession.updateOne(
    {
      _id: parsed.sessionId,
      revokedAt: null,
      $or: [
        { refreshTokenHash: parsed.hash },
        { previousRefreshTokenHash: parsed.hash, previousRefreshExpiresAt: { $gt: now } },
      ],
    },
    { $set: { revokedAt: now } },
  );
}

export async function authenticateMobileRequest(request) {
  const authorization = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return null;
  const payload = parseAccessToken(match[1]);
  if (!payload || !mongoose.isValidObjectId(payload.sid) || !mongoose.isValidObjectId(payload.sub)) return null;

  await connectDB();
  const now = new Date();
  const session = await MobileSession.findOne({
    _id: payload.sid,
    userId: payload.sub,
    revokedAt: null,
    expiresAt: { $gt: now },
  }).select('_id userId userSessionVersion expiresAt');
  if (!session) return null;

  const user = await User.findById(payload.sub);
  if (!user || user.role !== payload.role || session.userSessionVersion !== (user.mobileSessionVersion || 0) ||
      !(await isAccountActive(user))) {
    await MobileSession.updateOne({ _id: payload.sid, revokedAt: null }, { $set: { revokedAt: now } });
    return null;
  }
  return { user, session };
}

export async function revokeAllMobileSessions(userId) {
  await connectDB();
  await MobileSession.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}
