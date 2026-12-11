import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadMobileReport, toMobileReport } from '@/lib/mobile-case-view';
import { evidenceImagesForAssets, reportImageForDelivery } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Report not found.', 404);

    await connectDB();
    const report = await RescueReport.findById(id)
      .select('_id source submittedByUserId animalType status location locationCoordinates description image revision duplicateOf evidenceAssetIds createdAt updatedAt reporterName reporterEmail phone')
      .lean();
    if (!report || !canReadMobileReport(report, auth.user)) return mobileError('not_found', 'Report not found.', 404);
    const data = toMobileReport(report, { ...auth.user.toObject(), surface: 'mobile' });
    if (data.evidenceAssetIds) {
      const photo = reportImageForDelivery(report.image);
      data.evidenceImages = await evidenceImagesForAssets(data.evidenceAssetIds);
      if (photo) data.evidenceImages.unshift({ id: `${data.id}-photo`, url: photo, expiresIn: 600 });
    }
    return mobileJson({ success: true, data });
  } catch {
    return mobileServerError();
  }
}
