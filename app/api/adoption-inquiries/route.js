import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Animal from '@/models/Animal';
import AdoptionInquiry from '@/models/AdoptionInquiry';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { limitPublicIntake } from '@/lib/public-intake';
import { BodyTooLargeError, readBoundedBody } from '@/lib/bounded-body';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    if (new URL(request.url).searchParams.get('summary') === 'true') {
      const newCount = await AdoptionInquiry.countDocuments({ status: 'new' });
      return NextResponse.json({ success: true, data: { newCount } }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const inquiries = await AdoptionInquiry.find().sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, data: inquiries }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  try {
    const body = JSON.parse(await readBoundedBody(request, 16_384));
    const trimmed = (value) => typeof value === 'string' ? value.trim() : '';
    const applicantName = trimmed(body?.applicantName);
    const email = trimmed(body?.email).toLowerCase();
    const phone = trimmed(body?.phone);
    const location = trimmed(body?.location);
    const homeType = trimmed(body?.homeType);
    const experience = trimmed(body?.experience);
    const message = trimmed(body?.message);
    const animalId = body?.animalId;
    if (!applicantName || applicantName.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        phone.replace(/\D/g, '').length < 5 || phone.length > 40 || !location || location.length > 200 ||
        !['Apartment', 'Independent house', 'Farm', 'Other'].includes(homeType) || experience.length > 2000 || message.length > 2000 ||
        (animalId != null && animalId !== '' && (typeof animalId !== 'string' || !/^[a-f\d]{24}$/i.test(animalId)))) {
      return NextResponse.json({ success: false, error: 'Check your name, email, phone, location and home type.' }, { status: 422 });
    }
    const retryAfter = await limitPublicIntake(request, 'adoption', email);
    if (retryAfter) return NextResponse.json({ success: false, error: 'Too many enquiries. Try again later.' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });
    await connectDB();
    const animal = animalId ? await Animal.findOne(
      { _id: animalId, published: true, status: 'available' },
    ).select('name').lean() : null;
    if (animalId && !animal) {
      return NextResponse.json({ success: false, error: 'This animal is no longer available for adoption.' }, { status: 404 });
    }

    const inquiry = await AdoptionInquiry.create({
      ...(animal ? { animal: animal._id } : {}),
      animalName: animal?.name || 'General adoption enquiry',
      applicantName,
      email,
      phone,
      location,
      homeType,
      experience,
      message,
    });
    return NextResponse.json({ success: true, data: { _id: inquiry._id, status: inquiry.status } }, { status: 201 });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return NextResponse.json({ success: false, error: 'The adoption enquiry is too large.' }, { status: 413 });
    if (error instanceof SyntaxError) return NextResponse.json({ success: false, error: 'Submit a valid adoption enquiry.' }, { status: 400 });
    return NextResponse.json({ success: false, error: 'The adoption enquiry could not be submitted. Try again.' }, { status: 500 });
  }
}
