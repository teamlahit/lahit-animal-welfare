import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { requireCandidate, candidateUnauthorized } from '@/lib/candidate-api';
import { uploadImageSource } from '@/lib/cloudinary';
import { CaseWorkflowError, createRescueCase } from '@/lib/case-service';

export const dynamic = 'force-dynamic';

function isValidReportImage(image) {
  return !image || (image.startsWith('data:image/') && image.length <= 2_000_000);
}

export async function GET() {
  const session = await requireCandidate();
  if (!session) return candidateUnauthorized();

  try {
    await connectDB();
    const reports = await RescueReport.find({ reporterEmail: session.user.email.toLowerCase() }).select('-image').sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, data: reports }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message || 'Could not load rescue reports' }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await requireCandidate();
  if (!session) return candidateUnauthorized();

  try {
    const body = await request.json();
    if (!body.phone || !body.location || !body.description) {
      return NextResponse.json({ success: false, error: 'Phone, location, and description are required.' }, { status: 400 });
    }
    if (!isValidReportImage(body.image)) {
      return NextResponse.json({ success: false, error: 'Please upload a valid rescue photo smaller than 2 MB.' }, { status: 400 });
    }

    await connectDB();
    const uploadedImage = body.image
      ? await uploadImageSource(body.image, { folder: 'lahit/rescue-reports' })
      : null;
    const result = await createRescueCase({
      reporterName: session.user.name || 'LAHIT volunteer',
      reporterEmail: session.user.email.toLowerCase(),
      phone: body.phone.trim(),
      animalType: body.animalType || 'Other',
      location: body.location.trim(),
      description: body.description.trim(),
      image: uploadedImage?.secure_url || '',
    }, { actor: { ...session.user, surface: 'web' }, source: 'candidate' });
    const report = result.report;
    return NextResponse.json({ success: true, data: report }, { status: 201 });
  } catch (error) {
    if (error instanceof CaseWorkflowError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code, ...error.details }, { status: error.status });
    }
    return NextResponse.json({ success: false, error: error.message || 'Could not submit rescue report' }, { status: 500 });
  }
}
