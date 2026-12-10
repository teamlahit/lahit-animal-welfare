import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Volunteer from '@/models/Volunteer';
import User from '@/models/User';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

function nativeFormResponse(title, message, status = 200) {
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | LAHIT</title><style>body{font:16px system-ui,sans-serif;line-height:1.6;margin:0;background:#f7f6ef;color:#123c2e}main{max-width:38rem;margin:12vh auto;padding:2rem}a{color:#176b50;font-weight:700}</style></head><body><main><h1>${title}</h1><p>${message}</p><p><a href="/#volunteer">Return to LAHIT</a></p></main></body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    if (new URL(request.url).searchParams.get('summary') === 'true') {
      const pendingCount = await Volunteer.countDocuments({ status: 'pending' });
      return NextResponse.json({ success: true, data: { pendingCount } }, {
        headers: { 'Cache-Control': 'no-store, must-revalidate' },
      });
    }
    if (new URL(request.url).searchParams.get('eligible') === 'true') {
      const applications = await Volunteer.find({ status: 'approved' }).sort({ name: 1 }).lean();
      const emails = applications.map((volunteer) => volunteer.email);
      const users = await User.find({ role: 'volunteer', isActive: { $ne: false }, email: { $in: emails } })
        .select('_id name email')
        .lean();
      const usersByEmail = new Map(users.map((user) => [user.email.toLowerCase(), user]));
      return NextResponse.json({
        success: true,
        data: applications.flatMap((volunteer) => {
          const user = usersByEmail.get(volunteer.email.toLowerCase());
          return user ? [{
            id: volunteer._id,
            userId: user._id,
            name: user.name || volunteer.name,
            email: user.email,
            location: volunteer.location,
          }] : [];
        }),
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const volunteers = await Volunteer.find().sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, data: volunteers });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  const isNativeForm = !(request.headers.get('content-type') || '').includes('application/json');
  try {
    await connectDB();
    let body;
    if (isNativeForm) {
      const formData = await request.formData();
      body = {
        name: formData.get('name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        location: formData.get('location'),
        interest: formData.getAll('interest'),
        message: formData.get('message'),
      };
    } else {
      body = await request.json();
    }
    const interests = (Array.isArray(body.interest) ? body.interest : [body.interest])
      .filter(Boolean)
      .map((interest) => String(interest).trim())
      .filter(Boolean);
    if (interests.length === 0) {
      if (isNativeForm) return nativeFormResponse('Application not submitted', 'Please go back and choose at least one area of interest.', 400);
      return NextResponse.json({ success: false, error: 'Select at least one area of interest.' }, { status: 400 });
    }
    const volunteer = await Volunteer.create({
      name: body.name,
      email: body.email?.trim().toLowerCase(),
      phone: body.phone,
      location: body.location,
      interest: interests,
      message: body.message || '',
    });
    if (isNativeForm) return nativeFormResponse('Application received', 'Thank you for offering your time. The LAHIT team will review your application and contact you soon.', 201);
    return NextResponse.json({ success: true, data: volunteer }, { status: 201 });
  } catch (error) {
    if (isNativeForm) return nativeFormResponse('Application could not be submitted', 'Please try again later or contact the LAHIT team directly.', 500);
    return apiErrorResponse(error);
  }
}
