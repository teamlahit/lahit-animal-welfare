import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const REPORT_STATUSES = ['new', 'reviewing', 'dispatched', 'resolved', 'dismissed', 'duplicate'];

function encodeCursor(report) {
  return Buffer.from(JSON.stringify({ createdAt: report.createdAt.toISOString(), id: report._id.toString() }))
    .toString('base64url');
}

function decodeCursor(value) {
  if (!value || value.length > 512) return null;
  try {
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const createdAt = new Date(cursor.createdAt);
    if (!mongoose.isValidObjectId(cursor.id) || Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: new mongoose.Types.ObjectId(cursor.id) };
  } catch {
    return null;
  }
}

function toReportSummary(report, user) {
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

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();

    const { searchParams } = new URL(request.url);
    const rawLimit = searchParams.get('limit');
    const limit = rawLimit === null ? 25 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return mobileError('invalid_limit', 'Limit must be a whole number from 1 to 100.', 400);
    }

    const filters = [];
    const status = searchParams.get('status');
    if (status) {
      const statuses = status.split(',').map((value) => value.trim()).filter(Boolean);
      if (!statuses.length || statuses.some((value) => !REPORT_STATUSES.includes(value))) {
        return mobileError('invalid_status', 'One or more report statuses are invalid.', 400);
      }
      filters.push({ status: { $in: statuses } });
    }

    if (auth.user.role === 'volunteer') {
      filters.push({ assignedVolunteerId: auth.user._id });
    }

    if (searchParams.has('cursor')) {
      const cursor = decodeCursor(searchParams.get('cursor'));
      if (!cursor) return mobileError('invalid_cursor', 'The page cursor is invalid.', 400);
      filters.push({
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ],
      });
    }

    await connectDB();
    const query = filters.length ? { $and: filters } : {};
    const reports = await RescueReport.find(query)
      .select('_id animalType status location description createdAt updatedAt reporterName reporterEmail phone')
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = reports.length > limit;
    const page = hasMore ? reports.slice(0, limit) : reports;
    return mobileJson({
      success: true,
      data: page.map((report) => toReportSummary(report, auth.user)),
      page: { nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null },
    });
  } catch {
    return mobileServerError();
  }
}
