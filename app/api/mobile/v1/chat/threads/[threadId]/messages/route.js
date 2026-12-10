import { createHash } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import MobileChatMessage from '@/models/MobileChatMessage';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadChatThread } from '@/lib/mobile-chat';
import { publishChatUpdate } from '@/lib/mobile-chat-realtime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function publicMessage(message) {
  return {
    id: String(message._id),
    authorId: String(message.authorUserId),
    authorName: message.authorName,
    authorRole: message.authorRole,
    text: message.text,
    createdAt: message.createdAt,
  };
}

function includesContactDetails(text) {
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) return true;
  const withoutDates = text.replace(/\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?\b/g, '');
  return [...withoutDates.matchAll(/\+?\d[\d\s().-]{7,}\d/g)]
    .some(([value]) => {
      const digits = value.replace(/\D/g, '').length;
      return digits >= 10 && digits <= 15;
    });
}

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { threadId } = await params;
    if (!['team', 'staff'].includes(threadId)) return mobileError('not_found', 'Chat thread not found.', 404);
    if (!canReadChatThread(threadId, auth.user)) return mobileError('forbidden', 'This chat is only available to staff.', 403);

    const rawLimit = new URL(request.url).searchParams.get('limit');
    const limit = rawLimit === null ? 50 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return mobileError('invalid_limit', 'Limit must be a whole number from 1 to 100.', 400);
    }
    await connectDB();
    const newestFirst = await MobileChatMessage.find({ threadId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();
    return mobileJson({ success: true, data: newestFirst.reverse().map(publicMessage) });
  } catch {
    return mobileServerError();
  }
}

export async function POST(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { threadId } = await params;
    if (!['team', 'staff'].includes(threadId)) return mobileError('not_found', 'Chat thread not found.', 404);
    if (!canReadChatThread(threadId, auth.user)) return mobileError('forbidden', 'This chat is only available to staff.', 403);

    const body = await request.json().catch(() => null);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const idempotencyKey = request.headers.get('Idempotency-Key') || '';
    if (!text || text.length > 2000) return mobileError('invalid_message', 'Messages must contain 1 to 2,000 characters.', 422);
    if (!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      return mobileError('invalid_idempotency_key', 'A valid Idempotency-Key header is required.', 400);
    }
    if (includesContactDetails(text)) {
      return mobileError('contact_details_not_allowed', 'Keep reporter phone numbers and email addresses in the case contact card, not chat.', 422);
    }

    await connectDB();
    await MobileChatMessage.init();
    const payloadHash = createHash('sha256').update(text).digest('hex');
    let message;
    let inserted = false;
    try {
      const result = await MobileChatMessage.findOneAndUpdate(
        { threadId, authorUserId: auth.user._id, idempotencyKey },
        {
          $setOnInsert: {
            threadId,
            authorUserId: auth.user._id,
            authorName: auth.user.name || auth.user.email,
            authorRole: auth.user.role,
            idempotencyKey,
            payloadHash,
            text,
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true, includeResultMetadata: true },
      ).lean();
      message = result.value;
      inserted = result.lastErrorObject?.updatedExisting === false;
    } catch (error) {
      if (error?.code !== 11000) throw error;
      message = await MobileChatMessage.findOne({ threadId, authorUserId: auth.user._id, idempotencyKey }).lean();
    }
    if (!message) return mobileServerError();
    if (message.payloadHash !== payloadHash) {
      return mobileError('idempotency_conflict', 'This Idempotency-Key was already used for another message.', 409);
    }
    if (inserted) await publishChatUpdate(threadId);
    return mobileJson({ success: true, data: publicMessage(message) }, 201);
  } catch {
    return mobileServerError();
  }
}
