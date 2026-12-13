import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Volunteer from '@/models/Volunteer';
import User from '@/models/User';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { BodyTooLargeError, readBoundedBody } from '@/lib/bounded-body';
import { limitPublicIntake } from '@/lib/public-intake';

export const dynamic = 'force-dynamic';
const MAX_APPLICATION_BYTES = 16_384;

function nativeFormResponse(title, message, status, headers) {
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | LAHIT</title><style>body{font:16px system-ui,sans-serif;line-height:1.6;margin:0;background:#f7f6ef;color:#123c2e}main{max-width:38rem;margin:12vh auto;padding:2rem}a{color:#176b50;font-weight:700}</style></head><body><main><h1>${title}</h1><p>${message}</p><p><a href="/#volunteer">Return to LAHIT</a></p></main></body></html>`, {
    status,
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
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
    return NextResponse.json({ success: true, data: volunteers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  const contentType = request.headers.get('content-type') || '';
  const type = contentType.split(';')[0].trim().toLowerCase();
  const isNativeForm = type !== 'application/json';
  const fail = (message, status, extraHeaders = {}) => {
    const headers = { 'Cache-Control': 'no-store', ...extraHeaders };
    return isNativeForm
      ? nativeFormResponse('Application not submitted', message, status, headers)
      : NextResponse.json({ success: false, error: message }, { status, headers });
  };
  try {
    const raw = await readBoundedBody(request, MAX_APPLICATION_BYTES);
    let body;
    if (isNativeForm) {
      const formData = await new Response(raw, { headers: { 'Content-Type': contentType } }).formData().catch(() => null);
      if (!formData) return fail('Submit a valid volunteer application.', 400);
      body = {
        name: formData.get('name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        location: formData.get('location'),
        interest: formData.getAll('interest'),
        message: formData.get('message'),
      };
    } else {
      body = JSON.parse(raw.toString('utf8'));
    }
    const trim = (value) => typeof value === 'string' ? value.trim() : '';
    const name = trim(body?.name);
    const email = trim(body?.email).toLowerCase();
    const phone = trim(body?.phone);
    const location = trim(body?.location);
    const message = trim(body?.message);
    const choices = Array.isArray(body?.interest) ? body.interest : [body?.interest];
    const interest = [...new Set(choices.map(trim).filter(Boolean))];
    if (!name || name.length > 160 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        phone.length > 40 || phone.replace(/\D/g, '').length < 5 || !location || location.length > 200 || message.length > 4000 ||
        (body?.message != null && typeof body.message !== 'string')) {
      return fail('Check your name, email, phone, and location before submitting.', 400);
    }
    if (!interest.length || choices.length > 30 || choices.some((value) => typeof value !== 'string' || value.length > 160)) {
      return fail('Select at least one valid area of interest.', 400);
    }
    const retryAfter = await limitPublicIntake(request, 'volunteer', email);
    if (retryAfter) {
      return fail('Too many applications were submitted. Try again later.', 429, { 'Retry-After': String(retryAfter) });
    }
    const volunteer = await Volunteer.create({ name, email, phone, location, interest, message });
    const headers = { 'Cache-Control': 'no-store' };
    if (isNativeForm) return nativeFormResponse('Application received', 'Thank you for offering your time. The LAHIT team will review your application and contact you soon.', 201, headers);
    return NextResponse.json({ success: true, data: { _id: volunteer._id, status: volunteer.status } }, { status: 201, headers });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return fail('The volunteer application is too large.', 413);
    if (error instanceof SyntaxError) return fail('Submit a valid volunteer application.', 400);
    return fail('The application could not be submitted. Try again later.', 500);
  }
}
