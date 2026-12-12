import { randomUUID } from 'node:crypto';
import connectDB from '@/lib/mongodb';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { EvidenceError, createEvidenceUploadFields, EVIDENCE_FOLDER, mobileEvidenceConfig } from '@/lib/mobile-evidence';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized, readJsonBody } from '@/lib/mobile-api';
import { canReadMobileReport, isOpenMobileReport } from '@/lib/mobile-case-view';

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

    const body = await readJsonBody(request);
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
      if (!['admin', 'editor', 'volunteer'].includes(user.role) ||
          typeof body.draftId !== 'string' || !UUID_PATTERN.test(body.draftId)) {
        return mobileError('invalid_upload', 'A valid report draft is required for this photo.', 422);
      }
      reservation.draftId = body.draftId;
    } else {
      if (!canDispatch(user) && user.role !== 'volunteer') {
        return mobileError('forbidden', 'This account cannot add case evidence.', 403);
      }
      if (typeof body.reportId !== 'string' || !/^[a-f\d]{24}$/i.test(body.reportId)) {
        return mobileError('invalid_upload', 'Choose a valid case for this photo.', 422);
      }
      await connectDB();
      const report = await RescueReport.findById(body.reportId)
        .select('_id status submittedByUserId')
        .lean();
      if (!report || !isOpenMobileReport(report) || !canReadMobileReport(report, user)) {
        return mobileError('not_found', 'This active case is not available for an update.', 404);
      }
      reservation.reportId = report._id;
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

    const publicId = `${EVIDENCE_FOLDER}/${user._id}/${reservation.assetId}`;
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
