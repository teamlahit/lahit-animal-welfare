import { after } from 'next/server';
import User from '@/models/User';
import { authenticateMobileRequest, consumeMobileLoginAttempt, publicMobileUser } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { BodyTooLargeError, readBoundedBody } from '@/lib/bounded-body';
import { mobileAvatarUrl, removeMobileAvatar, uploadMobileAvatar } from '@/lib/mobile-avatar';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function profile(user) {
  return mobileJson({ success: true, data: { ...publicMobileUser(user), avatarUrl: mobileAvatarUrl(user.mobileAvatar) } });
}

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const user = await User.findById(auth.user._id).select('+mobileAvatar');
    return user ? profile(user) : mobileUnauthorized();
  } catch {
    return mobileServerError();
  }
}

export async function PATCH(request) {
  let uploaded;
  let saved = false;
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const raw = await readBoundedBody(request, 140_000);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return mobileError('invalid_profile', 'Check your profile details.', 422);
    }
    const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    const changingPhoto = body?.avatarJpeg !== undefined;
    const jpeg = body?.avatarJpeg;
    if (name.length < 2 || name.length > 80 || /[\p{Cc}\p{Cf}]/u.test(name) ||
        (changingPhoto && jpeg !== null && (typeof jpeg !== 'string' || jpeg.length > 135_000 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(jpeg)))) {
      return mobileError('invalid_profile', 'Enter a name between 2 and 80 characters and choose a valid photo.', 422);
    }
    const current = await User.findById(auth.user._id).select('+mobileAvatar');
    if (!current) return mobileUnauthorized();
    if (jpeg) {
      const limit = await consumeMobileLoginAttempt(`avatar:${current._id}`);
      if (!limit.allowed) return mobileError('rate_limited', 'Too many photo changes. Try again later.', 429);
      try {
        uploaded = await uploadMobileAvatar(jpeg, String(current._id));
      } catch {
        return mobileError('profile_photo_unavailable', 'Could not save the photo. Try a different image or save your name separately.', 502);
      }
    }

    const filter = { _id: current._id, ...(changingPhoto ? { mobileAvatar: current.mobileAvatar ?? null } : {}) };
    const updated = await User.findOneAndUpdate(filter, {
      $set: { name, ...(uploaded ? { mobileAvatar: uploaded } : {}) },
      ...(changingPhoto && !uploaded ? { $unset: { mobileAvatar: 1 } } : {}),
    }, { returnDocument: 'after', runValidators: true }).select('+mobileAvatar');
    if (!updated) return mobileError('profile_changed', 'Your profile changed. Reload it and try again.', 409);
    saved = true;

    if (changingPhoto && current.mobileAvatar) {
      after(() => removeMobileAvatar(current.mobileAvatar).catch(() => console.warn('LAHIT profile photo cleanup failed')));
    }
    return profile(updated);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return mobileError('profile_photo_too_large', 'Choose a smaller profile photo.', 413);
    return mobileServerError();
  } finally {
    if (uploaded && !saved) await removeMobileAvatar(uploaded).catch(() => {});
  }
}
