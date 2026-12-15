import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import connectDB from '@/lib/mongodb';
import { mobilePushConfigured, sendMobilePush } from '@/lib/fcm';
import { canReadMobileReport } from '@/lib/mobile-case-access';
import { canReadChatThread, chatPushPreview } from '@/lib/mobile-chat';
import CaseActivity from '@/models/CaseActivity';
import MobileChatMessage from '@/models/MobileChatMessage';
import MobilePushDevice from '@/models/MobilePushDevice';
import MobilePushEvent from '@/models/MobilePushEvent';
import MobileSession from '@/models/MobileSession';
import RescueReport from '@/models/RescueReport';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';

export const pushCategories = {
  newRescue: { channel: 'rescue-reports', title: 'New rescue report', body: 'Open LAHIT Connect to review the report.' },
  caseUpdate: { channel: 'case-updates', title: 'Rescue case updated', body: 'Open LAHIT Connect to see the latest update.' },
  chat: { channel: 'team-messages', title: 'New LAHIT message', body: 'Open LAHIT Connect to read the message.' },
};

export async function prepareMobilePush() {
  if (mobilePushConfigured()) await MobilePushEvent.init();
}

export async function enqueueMobilePush(event, session) {
  if (!mobilePushConfigured()) return;
  const now = new Date();
  await MobilePushEvent.updateOne({ _id: event.id }, {
    $setOnInsert: {
      kind: event.kind, actorId: event.actorId, reportId: event.reportId, threadId: event.threadId,
      createdAt: now, dueAt: now, expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    },
  }, { upsert: true, session });
}

export function scheduleMobilePush() {
  if (!mobilePushConfigured()) return;
  try {
    after(async () => {
      await drainMobilePush().catch(() => console.warn('LAHIT push queue unavailable'));
    });
  } catch {
    // The durable event can be dispatched from a later request or the worker.
  }
}

async function selectRecipients(event) {
  const devices = await MobilePushDevice.find({
    token: { $type: 'string' },
    ['preferences.' + event.kind]: true,
    registeredAt: { $lte: event.createdAt },
    expiresAt: { $gt: new Date() },
    _id: { $nin: event.doneDevices },
    ...(event.actorId ? { userId: { $ne: event.actorId } } : {}),
  }).lean();
  if (!devices.length) return [];

  const [sessions, users, report, participants] = await Promise.all([
    MobileSession.find({ _id: { $in: devices.map((device) => device.sessionId) }, revokedAt: null, expiresAt: { $gt: new Date() } }).lean(),
    User.find({ _id: { $in: devices.map((device) => device.userId) }, isActive: { $ne: false } }).select('role email mobileSessionVersion').lean(),
    event.reportId ? RescueReport.findById(event.reportId).select('status submittedByUserId').lean() : null,
    event.kind === 'caseUpdate' ? CaseActivity.distinct('actorUserId', { reportId: event.reportId }) : [],
  ]);
  const volunteerEmails = users.filter((user) => user.role === 'volunteer').map((user) => user.email);
  const approved = new Set(await Volunteer.distinct('email', { email: { $in: volunteerEmails }, status: 'approved' }));
  const usersById = new Map(users.map((user) => [String(user._id), user]));
  const sessionsById = new Map(sessions.map((session) => [String(session._id), session]));
  const participantIds = new Set(participants.map(String));

  return devices.filter((device) => {
    const userId = String(device.userId);
    const user = usersById.get(userId);
    const session = sessionsById.get(String(device.sessionId));
    if (!user || !session || String(session.userId) !== userId || session.userSessionVersion !== (user.mobileSessionVersion ?? 0)) return false;
    if (user.role === 'volunteer' && !approved.has(user.email)) return false;
    if (event.kind === 'chat') return canReadChatThread(event.threadId, user);
    if (!report || !canReadMobileReport(report, user)) return false;
    return event.kind !== 'caseUpdate' || user.role !== 'volunteer' ||
      String(report.submittedByUserId) === userId || participantIds.has(userId);
  });
}

async function dispatch(event) {
  let chat;
  if (event.kind === 'chat') {
    const match = /^chat:([a-f0-9]{24})$/i.exec(event._id);
    const message = match && await MobileChatMessage.findOne({ _id: match[1], threadId: event.threadId })
      .select('authorUserId authorName text').lean();
    if (!message) {
      await MobilePushEvent.updateOne({ _id: event._id, leaseId: event.leaseId }, {
        $set: { completedAt: new Date() }, $unset: { leaseId: 1, leaseUntil: 1 },
      });
      return;
    }
    event = { ...event, actorId: message.authorUserId };
    const author = await User.findById(message.authorUserId).select('name').lean();
    chat = chatPushPreview(event.threadId, message, author?.name || message.authorName);
  }
  const targets = await selectRecipients(event);
  const category = pushCategories[event.kind];
  let needsRetry = false;
  const lease = { _id: event._id, leaseId: event.leaseId };
  for (let index = 0; index < targets.length; index += 8) {
    const validLease = await MobilePushEvent.updateOne(lease, { $set: { leaseUntil: new Date(Date.now() + 60_000) } });
    if (!validLease.matchedCount) return;

    await Promise.all(targets.slice(index, index + 8).map(async (device) => {
      if (event.actorId && String(event.actorId) === String(device.userId)) return;
      const current = await MobilePushDevice.exists({
        _id: device._id, token: device.token, sessionId: device.sessionId, userId: device.userId,
        expiresAt: { $gt: new Date() }, registeredAt: { $lte: event.createdAt }, ['preferences.' + event.kind]: true,
      });
      const sessionActive = current && await MobileSession.exists({
        _id: device.sessionId, revokedAt: null, expiresAt: { $gt: new Date() },
      });
      if (!sessionActive) return;
      const status = await sendMobilePush({
        token: device.token,
        notification: chat ?? { title: category.title, body: category.body },
        data: {
          kind: event.kind, accountId: String(device.userId),
          ...(event.actorId ? { actorId: String(event.actorId) } : {}),
          ...(event.reportId ? { reportId: String(event.reportId) } : { threadId: event.threadId }),
        },
        android: {
          priority: 'HIGH', ttl: '3600s',
          restricted_package_name: process.env.LAHIT_MOBILE_STAGING === '1'
            ? 'org.lahitanimalwelfare.connect.preview'
            : 'org.lahitanimalwelfare.connect',
          notification: { channel_id: category.channel, tag: chat ? `chat:${device.userId}:${event.threadId}` : event._id, visibility: 'PRIVATE' },
        },
      });
      if (status === 'retry') {
        needsRetry = true;
        return;
      }
      if (status === 'unregistered') {
        await MobilePushDevice.updateOne(
          { _id: device._id, token: device.token, sessionId: device.sessionId }, { $unset: { token: 1 } },
        );
      }
      await MobilePushEvent.updateOne(lease, { $addToSet: { doneDevices: device._id } });
    }));
  }
  const delay = Math.min(30 * 60_000, 10_000 * (2 ** Math.min(event.attempts - 1, 8)));
  await MobilePushEvent.updateOne(lease, {
    $set: needsRetry ? { dueAt: new Date(Date.now() + delay) } : { completedAt: new Date() },
    $unset: { leaseId: 1, leaseUntil: 1 },
  });
}

export async function drainMobilePush() {
  if (!mobilePushConfigured()) return;
  await connectDB();
  const startedAt = Date.now();
  for (let index = 0; index < 12 && Date.now() - startedAt < 25_000; index += 1) {
    const now = new Date();
    const event = await MobilePushEvent.findOneAndUpdate({
      completedAt: null, dueAt: { $lte: now }, expiresAt: { $gt: now },
      $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
    }, {
      $set: { leaseId: randomUUID(), leaseUntil: new Date(now.getTime() + 60_000) },
      $inc: { attempts: 1 },
    }, { sort: { dueAt: 1 }, returnDocument: 'after' }).lean();
    if (!event) return;
    await dispatch(event);
  }
}
