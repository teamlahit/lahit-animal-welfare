import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Rescue from '@/models/Rescue';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { PRIVATE_CACHE_CONTROL } from '@/lib/cache-headers';

export const dynamic = 'force-dynamic';

const REQUIRED_RESCUE_FIELDS = {
  name: 'animal name',
  type: 'animal type',
  location: 'location',
  date: 'date',
  beforeImage: 'before image',
  afterImage: 'after image',
  story: 'story',
};
const RESCUE_TYPES = ['Dog', 'Cat', 'Cow', 'Bird', 'Monkey', 'Other'];

function missingRescueFields(rescue) {
  return Object.entries(REQUIRED_RESCUE_FIELDS)
    .filter(([field]) => !String(rescue[field] || '').trim())
    .map(([, label]) => label);
}

export async function GET(request, { params }) {
  try {
    await connectDB();
    const { id } = await params;
    const rescue = await Rescue.findById(id).lean();
    if (!rescue) {
      return NextResponse.json({ success: false, error: 'Rescue not found' }, { status: 404 });
    }
    if (!rescue.published && !(await requireAdmin())) {
      return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
    }
    return NextResponse.json({ success: true, data: rescue }, {
      headers: { 'Cache-Control': PRIVATE_CACHE_CONTROL },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const body = await request.json();
    const existingRescue = await Rescue.findById(id).lean();
    if (!existingRescue) {
      return NextResponse.json({ success: false, error: 'Rescue not found' }, { status: 404 });
    }

    const updates = { ...body, updatedAt: new Date() };
    if (body.published !== undefined) {
      updates.published = body.published === true || body.published === 'true';
    }
    const nextRescue = { ...existingRescue, ...updates };
    if (nextRescue.type && !RESCUE_TYPES.includes(nextRescue.type)) {
      return NextResponse.json({ success: false, error: 'Choose a valid animal type.' }, { status: 400 });
    }
    if (nextRescue.published) {
      const missingFields = missingRescueFields(nextRescue);
      if (missingFields.length) {
        return NextResponse.json({
          success: false,
          error: `Complete these fields before publishing: ${missingFields.join(', ')}.`,
        }, { status: 400 });
      }
    }

    const rescue = await Rescue.findByIdAndUpdate(id, updates, { returnDocument: 'after', runValidators: false });
    return NextResponse.json({ success: true, data: rescue });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const rescue = await Rescue.findByIdAndDelete(id);
    if (!rescue) {
      return NextResponse.json({ success: false, error: 'Rescue not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
