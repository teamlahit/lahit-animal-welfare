import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import CaseActivity from '@/models/CaseActivity';
import RescueReport from '@/models/RescueReport';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { evidenceImagesForAssets } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return Response.json({ success: false, error: 'Report not found' }, { status: 404 });
    }
    await connectDB();
    const exists = await RescueReport.exists({ _id: id });
    if (!exists) return Response.json({ success: false, error: 'Report not found' }, { status: 404 });
    const data = await CaseActivity.find({ reportId: id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .select('actorName actorRole type previousStatus nextStatus assignmentId volunteerUserId canonicalReportId reason note milestone assetIds createdAt revision')
      .lean();
    const assetIds = data.flatMap((entry) => entry.assetIds || []);
    const evidenceImages = await evidenceImagesForAssets(assetIds);
    const imagesById = new Map(evidenceImages.map((image) => [image.id, image]));
    const withEvidence = data.map((entry) => ({
      ...entry,
      evidenceImages: (entry.assetIds || []).map((assetId) => imagesById.get(assetId)).filter(Boolean),
    }));
    return Response.json({ success: true, data: withEvidence }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
