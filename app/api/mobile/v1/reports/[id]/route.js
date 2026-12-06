import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function toReportDetail(report, user) {
  const data = {
    id: report._id.toString(),
    animalType: report.animalType,
    status: report.status,
    location: report.location,
    description: report.description,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
  if (user.role === 'admin' || user.role === 'editor') {
    data.reporter = {
      name: report.reporterName,
      email: report.reporterEmail || '',
      phone: report.phone,
    };
  }
  return data;
}

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Report not found.', 404);

    await connectDB();
    const query = { _id: id };
    if (auth.user.role === 'volunteer') query.assignedVolunteerId = auth.user._id;
    const report = await RescueReport.findOne(query)
      .select('_id animalType status location description createdAt updatedAt reporterName reporterEmail phone')
      .lean();
    if (!report) return mobileError('not_found', 'Report not found.', 404);
    return mobileJson({ success: true, data: toReportDetail(report, auth.user) });
  } catch {
    return mobileServerError();
  }
}
