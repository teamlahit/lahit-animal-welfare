import connectDB from '@/lib/mongodb';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { EvidenceError, verifyCloudinaryEvidence } from '@/lib/mobile-evidence';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(error) {
  if (error instanceof EvidenceError) return mobileError(error.code, error.message, error.status);
  return mobileServerError();
}

export async function POST(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const body = await request.json().catch(() => null);
    if (typeof body?.uploadId !== 'string' || typeof body?.providerAssetId !== 'string') {
      return mobileError('invalid_upload', 'The upload confirmation is incomplete.', 400);
    }
    await connectDB();
    const upload = await MobileEvidenceUpload.findOne({ assetId: body.uploadId, ownerUserId: auth.user._id });
    if (!upload) return mobileError('upload_not_found', 'Photo upload not found.', 404);
    if (upload.publicId !== body.providerAssetId) {
      return mobileError('upload_mismatch', 'The uploaded photo does not match this reservation.', 409);
    }
    if (upload.status === 'attached') {
      return mobileJson({ success: true, data: { assetId: upload.assetId, attached: true } });
    }
    if (upload.status === 'completed' && upload.expiresAt > new Date()) {
      return mobileJson({ success: true, data: { assetId: upload.assetId, attached: false } });
    }
    if (upload.status !== 'reserved' || !upload.expiresAt || upload.expiresAt <= new Date()) {
      return mobileError('upload_expired', 'This upload expired. Select the photo again.', 409);
    }

    const verified = await verifyCloudinaryEvidence(upload.publicId);
    upload.status = 'completed';
    upload.format = verified.format;
    upload.bytes = verified.bytes;
    upload.expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await upload.save();
    return mobileJson({ success: true, data: { assetId: upload.assetId, attached: false } });
  } catch (error) {
    return failure(error);
  }
}
