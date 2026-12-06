import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { applyCaseAction, CaseWorkflowError } from '@/lib/case-service';
import { toMobileReport } from '@/lib/mobile-case-view';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(error) {
  if (error instanceof CaseWorkflowError) {
    return mobileError(error.code, error.message, error.status, error.details);
  }
  return mobileServerError();
}

export async function POST(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Report not found.', 404);
    const actor = { ...auth.user.toObject(), surface: 'mobile' };
    await connectDB();
    const scope = { _id: id };
    if (actor.role === 'volunteer') scope.assignedVolunteerId = actor._id;
    const visible = await RescueReport.findOne(scope).select('_id').lean();
    if (!visible) return mobileError('not_found', 'Report not found.', 404);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return mobileError('invalid_request', 'Submit a valid case action.', 400);
    }
    const report = await applyCaseAction(id, body, actor);
    return mobileJson({ success: true, data: toMobileReport(report, actor) });
  } catch (error) {
    return failure(error);
  }
}
