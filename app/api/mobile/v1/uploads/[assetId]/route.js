import connectDB from '@/lib/mongodb';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { EvidenceError, privateEvidenceUrl } from '@/lib/mobile-evidence';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadMobileReport, isOpenMobileReport } from '@/lib/mobile-case-view';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function canReadStaffEvidence(user) {
  return user.role === 'admin' ||
    (user.role === 'editor' && (user.mobileCapabilities || []).includes('cases:dispatch'));
}

function failure(error) {
  if (error instanceof EvidenceError) return mobileError(error.code, error.message, error.status);
  return mobileServerError();
}

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { assetId } = await params;
    if (typeof assetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(assetId)) {
      return mobileError('not_found', 'Photo not found.', 404);
    }
    await connectDB();
    const asset = await MobileEvidenceUpload.findOne({ assetId, status: 'attached' })
      .select('assetId ownerUserId purpose reportId publicId format')
      .lean();
    if (!asset || !asset.reportId) return mobileError('not_found', 'Photo not found.', 404);
    const report = await RescueReport.findById(asset.reportId)
      .select('submittedByUserId status')
      .lean();
    if (!report) return mobileError('not_found', 'Photo not found.', 404);

    const user = auth.user;
    const staff = canReadStaffEvidence(user);
    const canReadCase = canReadMobileReport(report, user);
    const submitter = user.role === 'volunteer' && asset.purpose === 'report_evidence' &&
      String(report.submittedByUserId) === user._id.toString();
    const openCaseVolunteer = user.role === 'volunteer' && isOpenMobileReport(report) && canReadCase;
    const updateOwner = user.role === 'volunteer' && asset.purpose === 'case_update' &&
      String(asset.ownerUserId) === user._id.toString();
    if (!staff && !submitter && !openCaseVolunteer && !(canReadCase && updateOwner)) {
      return mobileError('not_found', 'Photo not found.', 404);
    }

    return mobileJson({
      success: true,
      data: {
        assetId: asset.assetId,
        url: privateEvidenceUrl(asset),
        expiresIn: 600,
      },
    });
  } catch (error) {
    return failure(error);
  }
}
