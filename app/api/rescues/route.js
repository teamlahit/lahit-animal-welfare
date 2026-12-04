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

export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get('all') === 'true';
    if (includeAll && !(await requireAdmin())) return unauthorizedResponse();
    
    const query = includeAll ? {} : { published: true };
    const rescues = await Rescue.find(query).sort({ createdAt: -1 }).lean();
    
    return NextResponse.json({ success: true, data: rescues }, {
      headers: { 'Cache-Control': PRIVATE_CACHE_CONTROL }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const body = await request.json();
    const published = body.published === true || body.published === 'true';
    const payload = { ...body, published };
    if (payload.type && !RESCUE_TYPES.includes(payload.type)) {
      return NextResponse.json({ success: false, error: 'Choose a valid animal type.' }, { status: 400 });
    }
    const missingFields = published ? missingRescueFields(payload) : [];
    if (missingFields.length) {
      return NextResponse.json({
        success: false,
        error: `Complete these fields before publishing: ${missingFields.join(', ')}.`,
      }, { status: 400 });
    }
    const rescue = await new Rescue(payload).save({ validateBeforeSave: false });
    return NextResponse.json({ success: true, data: rescue }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
