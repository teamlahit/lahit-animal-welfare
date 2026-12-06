import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { approveVolunteerApplication, resendVolunteerInvite, setVolunteerAccountActive } from '@/lib/volunteer-management';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function canManageVolunteers(user) {
  return user.role === 'admin' ||
    (user.role === 'editor' && (user.mobileCapabilities || []).includes('volunteers:manage'));
}

export async function POST(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    if (!canManageVolunteers(auth.user)) {
      return mobileError('forbidden', 'Volunteer management is not available to this account.', 403);
    }
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Volunteer application not found.', 404);
    const body = await request.json().catch(() => null);
    const action = body?.action;
    if (!['approve', 'resend_invite', 'deactivate', 'restore'].includes(action)) {
      return mobileError('invalid_action', 'Choose a supported volunteer action.', 400);
    }

    await connectDB();
    const result = action === 'approve'
      ? await approveVolunteerApplication(id)
      : action === 'resend_invite'
        ? await resendVolunteerInvite(id)
        : await setVolunteerAccountActive(id, action === 'restore');

    if (!result.success) return mobileError('volunteer_action_failed', result.error, result.status || 400);
    return mobileJson({ success: true, data: result.data }, action === 'approve' ? 201 : 200);
  } catch {
    return mobileServerError();
  }
}
