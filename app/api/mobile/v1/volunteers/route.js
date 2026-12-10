import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';
import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function encodeCursor(item) {
  return Buffer.from(JSON.stringify({ createdAt: item.createdAt.toISOString(), id: item._id.toString() }))
    .toString('base64url');
}

function decodeCursor(value) {
  if (!value || value.length > 512) return null;
  try {
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const createdAt = new Date(cursor.createdAt);
    if (!mongoose.isValidObjectId(cursor.id) || Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: cursor.id };
  } catch {
    return null;
  }
}

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const capabilities = auth.user.mobileCapabilities || [];
    if (auth.user.role !== 'admin' && !(auth.user.role === 'editor' && capabilities.includes('volunteers:manage'))) {
      return mobileError('forbidden', 'Volunteer management is not available to this account.', 403);
    }

    const { searchParams } = new URL(request.url);
    const view = searchParams.get('view') || 'eligible';
    const rawLimit = searchParams.get('limit');
    const limit = rawLimit === null ? 25 : Number(rawLimit);
    if (!['eligible', 'applications'].includes(view)) {
      return mobileError('invalid_view', 'Choose eligible volunteers or applications.', 400);
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return mobileError('invalid_limit', 'Limit must be a whole number from 1 to 100.', 400);
    }
    const statusFilter = searchParams.get('status');
    if (statusFilter && !['pending', 'contacted', 'approved', 'rejected'].includes(statusFilter)) {
      return mobileError('invalid_status', 'The application status is invalid.', 400);
    }
    const cursor = searchParams.has('cursor') ? decodeCursor(searchParams.get('cursor')) : null;
    if (searchParams.has('cursor') && !cursor) return mobileError('invalid_cursor', 'The page cursor is invalid.', 400);

    await connectDB();
    if (view === 'eligible') {
      const approvedEmails = await Volunteer.distinct('email', { status: 'approved' });
      const query = { role: 'volunteer', isActive: { $ne: false }, email: { $in: approvedEmails } };
      if (cursor) {
        query.$or = [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ];
      }
      const users = await User.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).select('_id name email createdAt').lean();
      const hasMore = users.length > limit;
      const data = (hasMore ? users.slice(0, limit) : users).map((user) => ({
        _id: user._id,
        userId: user._id,
        name: user.name,
        email: user.email,
        accountActive: true,
        createdAt: user.createdAt,
      }));
      return mobileJson({
        success: true,
        data,
        page: { nextCursor: hasMore ? encodeCursor(data[data.length - 1]) : null },
      });
    }

    const query = statusFilter ? { status: statusFilter } : {};
    if (cursor) {
      query.$or = [
        { createdAt: { $lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
      ];
    }
    const applications = await Volunteer.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
    const hasMore = applications.length > limit;
    const applicationPage = hasMore ? applications.slice(0, limit) : applications;
    const emails = applicationPage.map((item) => item.email.toLowerCase());
    const users = await User.find({
      role: 'volunteer',
      email: { $in: emails },
    }).select('_id name email isActive').lean();
    const usersByEmail = new Map(users.map((user) => [user.email.toLowerCase(), user]));
    const rows = applicationPage.flatMap((application) => {
      const user = usersByEmail.get(application.email.toLowerCase());
      return [{
        _id: application._id,
        userId: user?._id || null,
        name: user?.name || application.name,
        email: application.email,
        phone: application.phone,
        location: application.location,
        interest: application.interest,
        status: application.status,
        accountActive: Boolean(user && user.isActive !== false),
        createdAt: application.createdAt,
      }];
    });
    return mobileJson({
      success: true,
      data: rows,
      page: { nextCursor: hasMore ? encodeCursor(applicationPage[applicationPage.length - 1]) : null },
    });
  } catch {
    return mobileServerError();
  }
}
