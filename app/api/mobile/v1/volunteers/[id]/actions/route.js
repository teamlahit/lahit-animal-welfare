import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import { approveVolunteerApplication, rejectVolunteerApplication, resendVolunteerInvite, setVolunteerAccountActive } from '@/lib/volunteer-management';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized, readJsonBody } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function canManageVolunteers(user) {
  return user.role === 'admin' ||
    (user.role === 'editor' && (user.mobileCapabilities || []).includes('volunteers:manage'));
}

const applicationActions = new Map([
  ['approve', approveVolunteerApplication],
  ['reject', rejectVolunteerApplication],
  ['resend_invite', resendVolunteerInvite],
  ['deactivate', (id) => setVolunteerAccountActive(id, false)],
  ['restore', (id) => setVolunteerAccountActive(id, true)],
]);

export async function POST(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    if (!canManageVolunteers(auth.user)) {
      return mobileError('forbidden', 'Volunteer management is not available to this account.', 403);
    }
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Volunteer application not found.', 404);
    const body = await readJsonBody(request);
    const action = body?.action;
    const execute = applicationActions.get(action);
    if (!execute) {
      return mobileError('invalid_action', 'Choose a supported volunteer action.', 400);
    }
    const expectedStatus = action === 'approve' ? body.expectedStatus : undefined;
    if (expectedStatus !== undefined && !['pending', 'contacted', 'approved', 'rejected'].includes(expectedStatus)) {
      return mobileError('invalid_status', 'The application status is invalid.', 400);
    }

    await connectDB();
    const result = await execute(id, expectedStatus);

    if (!result.success) return mobileError('volunteer_action_failed', result.error, result.status || 400);
    return mobileJson({ success: true, data: result.data }, action === 'approve' ? 201 : 200);
  } catch {
    return mobileServerError();
  }
}
