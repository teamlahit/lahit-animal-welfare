import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import CaseActivity from '@/models/CaseActivity';
import RescueReport from '@/models/RescueReport';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';
import { evidenceImagesForAssets } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function encodeCursor(activity) {
  return Buffer.from(JSON.stringify({ createdAt: activity.createdAt.toISOString(), id: activity._id.toString() }))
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

function toVisibleActivity(activity, canReadPrivate, fullStaff) {
  return {
    id: activity._id.toString(),
    type: activity.type,
    actorName: activity.actorName,
    ...(fullStaff && activity.reason ? { reason: activity.reason } : {}),
    ...(canReadPrivate && activity.note ? { note: activity.note } : {}),
    ...(activity.milestone ? { milestone: activity.milestone } : {}),
    ...(canReadPrivate && activity.assetIds?.length ? { assetIds: activity.assetIds } : {}),
    createdAt: activity.createdAt,
    revision: activity.revision,
  };
}

export async function GET(request, { params }) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return mobileError('not_found', 'Report not found.', 404);
    const { searchParams } = new URL(request.url);
    const rawLimit = searchParams.get('limit');
    const limit = rawLimit === null ? 25 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return mobileError('invalid_limit', 'Limit must be a whole number from 1 to 100.', 400);
    }

    await connectDB();
    const staff = auth.user.role === 'admin' || auth.user.role === 'editor';
    const fullStaff = auth.user.role === 'admin' ||
      (auth.user.role === 'editor' && (auth.user.mobileCapabilities || []).includes('cases:dispatch'));
    const scope = { _id: id };
    if (!staff) {
      scope.$or = [
        { assignedVolunteerId: auth.user._id },
        { submittedByUserId: auth.user._id },
      ];
    }
    const report = await RescueReport.findOne(scope).select('_id assignment assignedVolunteerId submittedByUserId').lean();
    if (!report) return mobileError('not_found', 'Report not found.', 404);

    const filters = [{ reportId: report._id }];
    if (!staff) {
      const userId = auth.user._id.toString();
      const acceptedAssignee = report.assignment?.status === 'accepted' &&
        String(report.assignment.volunteerUserId) === userId;
      if (acceptedAssignee) {
        filters.push({ audience: 'case_team', assignmentId: report.assignment.id });
      } else {
        filters.push({ type: { $in: ['report_created', 'resolved', 'dismissed', 'duplicate_linked'] } });
      }
    } else if (!fullStaff) {
      filters.push({ type: { $in: ['report_created', 'review_started', 'assigned', 'reassigned', 'offer_accepted', 'offer_declined', 'resolved', 'dismissed', 'duplicate_marked', 'duplicate_linked'] } });
    }
    if (searchParams.has('cursor')) {
      const cursor = decodeCursor(searchParams.get('cursor'));
      if (!cursor) return mobileError('invalid_cursor', 'The activity cursor is invalid.', 400);
      filters.push({
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ],
      });
    }

    const activities = await CaseActivity.find({ $and: filters })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = activities.length > limit;
    const page = hasMore ? activities.slice(0, limit) : activities;
    return mobileJson({
      success: true,
      data: await Promise.all(page.map(async (activity) => {
        const canReadPrivate = fullStaff || (!staff && report.assignment?.status === 'accepted' &&
          String(report.assignment.volunteerUserId) === auth.user._id.toString());
        const item = toVisibleActivity(activity, canReadPrivate, fullStaff);
        if (canReadPrivate && item.assetIds?.length) item.evidenceImages = await evidenceImagesForAssets(item.assetIds);
        return item;
      })),
      page: { nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null },
    });
  } catch {
    return mobileServerError();
  }
}
