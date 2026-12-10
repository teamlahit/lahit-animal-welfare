import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { CaseWorkflowError, createRescueCase } from '@/lib/case-service';
import { toMobileReport } from '@/lib/mobile-case-view';
import { evidenceImagesForAssets } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const REPORT_STATUSES = ['new', 'reviewing', 'dispatched', 'resolved', 'dismissed', 'duplicate'];
const OPEN_STATUSES = ['new', 'reviewing', 'dispatched'];
const CLOSED_STATUSES = ['resolved', 'dismissed', 'duplicate'];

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

function workflowFailure(error) {
  if (error instanceof CaseWorkflowError) {
    return mobileError(error.code, error.message, error.status, error.details);
  }
  return mobileServerError();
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
    const statuses = status ? status.split(',').map((value) => value.trim()).filter(Boolean) : [];
    if (statuses.some((value) => !['all', 'open', 'closed', ...REPORT_STATUSES].includes(value)) ||
        statuses.length > 1 && statuses.some((value) => ['all', 'open', 'closed'].includes(value))) {
      return mobileError('invalid_status', 'One or more report statuses are invalid.', 400);
    }

    if (auth.user.role === 'volunteer') {
      const view = searchParams.get('view') || 'open';
      if (!['open', 'submitted'].includes(view)) {
        return mobileError('invalid_view', 'Choose open cases or reports you submitted.', 400);
      }
      filters.push(view === 'submitted'
        ? { submittedByUserId: auth.user._id }
        : { status: { $in: OPEN_STATUSES } });
      if (statuses.length) {
        const requested = statuses[0] === 'all' ? null
          : statuses[0] === 'open' ? OPEN_STATUSES
            : statuses[0] === 'closed' ? CLOSED_STATUSES : statuses;
        if (requested) filters.push({ status: { $in: requested } });
      }
    } else if (statuses.length && statuses[0] !== 'all') {
      const requested = statuses[0] === 'open' ? OPEN_STATUSES
        : statuses[0] === 'closed' ? CLOSED_STATUSES : statuses;
      filters.push({ status: { $in: requested } });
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
      .select('_id source submittedByUserId animalType status location locationCoordinates description revision duplicateOf evidenceAssetIds createdAt updatedAt reporterName reporterEmail phone')
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = reports.length > limit;
    const page = hasMore ? reports.slice(0, limit) : reports;
    return mobileJson({
      success: true,
      data: await Promise.all(page.map(async (report) => {
        const data = toMobileReport(report, { ...auth.user.toObject(), surface: 'mobile' });
        if (data.evidenceAssetIds?.length) data.evidenceImages = await evidenceImagesForAssets(data.evidenceAssetIds);
        return data;
      })),
      page: { nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null },
    });
  } catch {
    return mobileServerError();
  }
}

export async function POST(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    if (!['admin', 'editor', 'volunteer'].includes(auth.user.role)) {
      return mobileError('forbidden', 'This account cannot submit rescue reports from the app.', 403);
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return mobileError('invalid_request', 'Submit a valid report form.', 400);
    }
    const result = await createRescueCase(body, {
      actor: { ...auth.user.toObject(), surface: 'mobile' },
      source: 'mobile',
      idempotencyKey: request.headers.get('Idempotency-Key'),
    });
    return mobileJson(
      { success: true, data: toMobileReport(result.report, { ...auth.user.toObject(), surface: 'mobile' }) },
      result.replayed ? 200 : 201,
    );
  } catch (error) {
    return workflowFailure(error);
  }
}
