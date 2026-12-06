import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { canReadMobileReport, toMobileReport } from '@/lib/mobile-case-view';
import { evidenceImagesForAssets } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Report not found.', 404);

    await connectDB();
    const query = { _id: id };
    if (auth.user.role === 'volunteer') {
      query.$or = [
        { assignedVolunteerId: auth.user._id },
        { submittedByUserId: auth.user._id },
      ];
    }
    const report = await RescueReport.findOne(query)
      .select('_id source submittedByUserId animalType status location locationCoordinates description revision assignment assignedVolunteerId duplicateOf evidenceAssetIds createdAt updatedAt reporterName reporterEmail phone')
      .lean();
    if (!report || !canReadMobileReport(report, auth.user)) return mobileError('not_found', 'Report not found.', 404);
    const data = toMobileReport(report, { ...auth.user.toObject(), surface: 'mobile' });
    if (data.evidenceAssetIds?.length) data.evidenceImages = await evidenceImagesForAssets(data.evidenceAssetIds);
    return mobileJson({ success: true, data });
  } catch {
    return mobileServerError();
  }
}
