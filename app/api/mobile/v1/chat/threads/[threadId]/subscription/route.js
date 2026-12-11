import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadChatThread } from '@/lib/mobile-chat';
import { createChatSubscription } from '@/lib/mobile-chat-realtime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { threadId } = await params;
    if (!['team', 'staff'].includes(threadId)) return mobileError('not_found', 'Chat thread not found.', 404);
    if (!canReadChatThread(threadId, auth.user)) return mobileError('forbidden', 'This chat is only available to staff.', 403);

    const subscription = createChatSubscription(threadId, auth.user._id);
    if (!subscription) return mobileError('realtime_unavailable', 'Live chat delivery is unavailable.', 503);
    return mobileJson({ success: true, data: subscription });
  } catch {
    return mobileServerError();
  }
}
