import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import MobileChatMessage from '@/models/MobileChatMessage';
import User from '@/models/User';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const threads = [{ id: 'team', title: 'LAHIT team', description: 'Shared updates for the whole LAHIT team.' }];
    if (auth.user.role === 'admin' || auth.user.role === 'editor') {
      threads.push({ id: 'staff', title: 'Staff coordination', description: 'Private coordination for admins and co-admins.' });
    }
    const data = await Promise.all(threads.map(async (thread) => {
      const message = await MobileChatMessage.findOne({ threadId: thread.id })
        .sort({ createdAt: -1, _id: -1 }).select('authorUserId authorName text createdAt').lean();
      if (!message) return { ...thread, latest: null };
      const author = await User.findById(message.authorUserId).select('name').lean();
      const name = author?.name || message.authorName;
      return { ...thread, latest: {
        authorName: !name || /^[^\s@]+@[^\s@]+$/.test(name) ? 'LAHIT team member' : name,
        text: message.text.slice(0, 120), createdAt: message.createdAt,
      } };
    }));
    return mobileJson({ success: true, data });
  } catch {
    return mobileServerError();
  }
}
