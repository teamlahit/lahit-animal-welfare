import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import MobileChatMessage from '@/models/MobileChatMessage';
import User from '@/models/User';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadChatThread, safeChatName } from '@/lib/mobile-chat';
import { publishChatUpdate } from '@/lib/mobile-chat-realtime';
import { mobilePushConfigured } from '@/lib/fcm';
import { enqueueMobilePush, prepareMobilePush, scheduleMobilePush } from '@/lib/mobile-push';
import { mobileAvatarUrl } from '@/lib/mobile-avatar';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function publicMessage(message, profile) {
  const name = profile?.name || message.authorName;
  return {
    id: String(message._id),
    authorId: String(message.authorUserId),
    authorName: safeChatName(name),
    authorAvatarUrl: profile?.avatarUrl ?? null,
    authorRole: message.authorRole,
    text: message.text,
    ...(message.replyTo?.id ? { replyTo: message.replyTo } : {}),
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
    const authorIds = [...new Set(newestFirst.map((message) => String(message.authorUserId)))];
    const authors = await User.find({ _id: { $in: authorIds } }).select('_id name +mobileAvatar').lean();
    const authorsById = new Map(authors.map((author) => [String(author._id), {
      name: author.name, avatarUrl: mobileAvatarUrl(author.mobileAvatar),
    }]));
    return mobileJson({ success: true, capabilities: { replies: true }, data: newestFirst.reverse().map((message) => publicMessage(message, authorsById.get(String(message.authorUserId)))) });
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
    await Promise.all([MobileChatMessage.init(), prepareMobilePush()]);
    let replyTo;
    if (body.replyToId != null) {
      if (typeof body.replyToId !== 'string' || !/^[a-f0-9]{24}$/i.test(body.replyToId)) {
        return mobileError('invalid_reply', 'Choose a message from this chat to reply to.', 422);
      }
      const original = await MobileChatMessage.findOne({ _id: body.replyToId, threadId }).select('authorName text').lean();
      if (!original) return mobileError('invalid_reply', 'That message is no longer available in this chat.', 422);
      replyTo = { id: String(original._id), authorName: safeChatName(original.authorName), text: Array.from(original.text).slice(0, 240).join('') };
    }
    const payloadHash = createHash('sha256').update(replyTo ? JSON.stringify([text, replyTo.id]) : text).digest('hex');
    let message;
    let inserted = false;
    async function storeMessage(session = null) {
      const result = await MobileChatMessage.findOneAndUpdate(
        { threadId, authorUserId: auth.user._id, idempotencyKey },
        {
          $setOnInsert: {
            threadId,
            authorUserId: auth.user._id,
            authorName: auth.user.name || 'LAHIT team member',
            authorRole: auth.user.role,
            idempotencyKey,
            payloadHash,
            text,
            ...(replyTo ? { replyTo } : {}),
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true, includeResultMetadata: true, session },
      ).lean();
      message = result.value;
      inserted = result.lastErrorObject?.updatedExisting === false;
      if (inserted && message) {
        await enqueueMobilePush({ id: `chat:${message._id}`, kind: 'chat', actorId: auth.user._id, threadId }, session);
      }
    }
    try {
      if (mobilePushConfigured()) await mongoose.connection.transaction(storeMessage);
      else await storeMessage();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      message = await MobileChatMessage.findOne({ threadId, authorUserId: auth.user._id, idempotencyKey }).lean();
      inserted = false;
    }
    if (!message) return mobileServerError();
    if (message.payloadHash !== payloadHash) {
      return mobileError('idempotency_conflict', 'This Idempotency-Key was already used for another message.', 409);
    }
    if (inserted) {
      scheduleMobilePush();
      await publishChatUpdate(threadId);
    }
    return mobileJson({ success: true, data: publicMessage(message) }, 201);
  } catch {
    return mobileServerError();
  }
}
