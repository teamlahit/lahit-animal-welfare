import { randomUUID } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { EvidenceError, createEvidenceUploadFields, mobileEvidenceConfig } from '@/lib/mobile-evidence';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canDispatch(user) {
  return user.role === 'admin' ||
    (user.role === 'editor' && (user.mobileCapabilities || []).includes('cases:dispatch'));
}

function failure(error) {
  if (error instanceof EvidenceError) return mobileError(error.code, error.message, error.status);
  return mobileServerError();
}

export async function POST(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    mobileEvidenceConfig();

    const body = await request.json().catch(() => null);
    if (!body || !['report_evidence', 'case_update'].includes(body.purpose)) {
      return mobileError('invalid_upload', 'Choose a valid evidence upload purpose.', 422);
    }
    const user = auth.user;
    const now = new Date();
    const reservation = {
      assetId: randomUUID(),
      ownerUserId: user._id,
      purpose: body.purpose,
      expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    };

    if (body.purpose === 'report_evidence') {
      if (!['admin', 'volunteer'].includes(user.role) || !UUID_PATTERN.test(body.draftId || '')) {
        return mobileError('invalid_upload', 'A valid report draft is required for this photo.', 422);
      }
      reservation.draftId = body.draftId;
    } else {
      if (!canDispatch(user) && user.role !== 'volunteer') {
        return mobileError('forbidden', 'This account cannot add case evidence.', 403);
      }
      if (!/^[a-f\d]{24}$/i.test(body.reportId || '')) {
        return mobileError('invalid_upload', 'Choose a valid case for this photo.', 422);
      }
      await connectDB();
      const report = await RescueReport.findById(body.reportId)
        .select('_id status assignment assignedVolunteerId')
        .lean();
      if (!report || !['new', 'reviewing', 'dispatched'].includes(report.status)) {
        return mobileError('not_found', 'This active case is not available for an update.', 404);
      }
      if (user.role === 'volunteer' && (
        report.assignment?.status !== 'accepted' ||
        String(report.assignment.volunteerUserId) !== user._id.toString() ||
        report.assignment.id !== body.assignmentId
      )) {
        return mobileError('forbidden', 'Only the volunteer who accepted this assignment can add photos.', 403);
      }
      reservation.reportId = report._id;
      reservation.assignmentId = report.assignment?.id || null;
    }

    await connectDB();
    await MobileEvidenceUpload.init();
    const recentReservations = await MobileEvidenceUpload.countDocuments({
      ownerUserId: user._id,
      createdAt: { $gt: new Date(now.getTime() - 60 * 60 * 1000) },
    });
    if (recentReservations >= 12) {
      return mobileError('upload_rate_limited', 'Too many photo uploads. Try again later.', 429);
    }

    const publicId = `lahit-mobile-staging/evidence/${user._id}/${reservation.assetId}`;
    const signed = createEvidenceUploadFields({ publicId, timestamp: Math.floor(now.getTime() / 1000) });
    await MobileEvidenceUpload.create({ ...reservation, publicId });
    return mobileJson({
      success: true,
      data: {
        uploadId: reservation.assetId,
        uploadUrl: signed.uploadUrl,
        fields: signed.fields,
        maxBytes: 8 * 1024 * 1024,
      },
    });
  } catch (error) {
    return failure(error);
  }
}
