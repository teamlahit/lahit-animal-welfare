import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { uploadImageSource } from '@/lib/cloudinary';
import { CaseWorkflowError, createRescueCase } from '@/lib/case-service';
import { EvidenceError, evidenceImagesForAssets, reportImageForDelivery, uploadGuestPhoto, usesPrivateReportPhotos } from '@/lib/mobile-evidence';
import { limitPublicIntake } from '@/lib/public-intake';
import { BodyTooLargeError, readBoundedBody } from '@/lib/bounded-body';

export const dynamic = 'force-dynamic';

function isValidReportImage(image) {
  return image == null || image === '' || (typeof image === 'string' && image.length <= 2_000_000 &&
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image));
}

function nativeFormResponse(title, message, status = 200) {
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | LAHIT</title><style>body{font:16px system-ui,sans-serif;line-height:1.6;margin:0;background:#f7f6ef;color:#123c2e}main{max-width:38rem;margin:12vh auto;padding:2rem}a{color:#176b50;font-weight:700}</style></head><body><main><h1>${title}</h1><p>${message}</p><p><a href="/#emergency">Return to LAHIT</a></p></main></body></html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    if (new URL(request.url).searchParams.get('summary') === 'true') {
      const newCount = await RescueReport.countDocuments({ status: 'new' });
      return NextResponse.json({ success: true, data: { newCount } }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const reports = await RescueReport.find().sort({ createdAt: -1 }).lean();
    const assetIds = reports.flatMap((report) => report.evidenceAssetIds || []);
    const evidenceImages = await evidenceImagesForAssets(assetIds);
    const imagesById = new Map(evidenceImages.map((image) => [image.id, image]));
    const data = reports.map((report) => ({
      ...report,
      image: reportImageForDelivery(report.image),
      evidenceImages: (report.evidenceAssetIds || []).map((assetId) => imagesById.get(assetId)).filter(Boolean),
    }));
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  const isNativeForm = !(request.headers.get('content-type') || '').includes('application/json');
  try {
    const raw = await readBoundedBody(request, 2_100_000);
    let body;
    if (isNativeForm) {
      const formData = await new Response(raw, { headers: request.headers }).formData();
      body = Object.fromEntries(formData.entries());
    } else {
      body = JSON.parse(raw);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: 'Submit a valid rescue report.' }, { status: 400 });
    }
    const session = await getServerSession(authOptions);
    if (!isValidReportImage(body.image)) {
      if (isNativeForm) return nativeFormResponse('Report not submitted', 'Please choose a valid photo smaller than 2 MB and try again.', 400);
      return NextResponse.json({ success: false, error: 'Please upload a valid rescue photo smaller than 2 MB.' }, { status: 400 });
    }
    if (!session?.user) {
      const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-15) : '';
      const retryAfter = await limitPublicIntake(request, 'rescue', phone);
      if (retryAfter) {
        if (isNativeForm) return nativeFormResponse('Please try again later', 'Too many rescue reports were sent. For urgent veterinary help, call 1962.', 429);
        return NextResponse.json({ success: false, error: 'Too many rescue reports. Try again later.' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });
      }
    }
    const idempotencyKey = request.headers.get('Idempotency-Key');
    const prepareImage = body.image ? async () => {
      if (usesPrivateReportPhotos()) return uploadGuestPhoto(body.image, idempotencyKey);
      const uploaded = await uploadImageSource(body.image, { folder: 'lahit/rescue-reports' });
      return uploaded?.secure_url || '';
    } : undefined;
    const result = await createRescueCase({
      reporterName: body.reporterName || body.name,
      reporterEmail: session?.user?.role === 'volunteer' ? session.user.email : body.reporterEmail || '',
      phone: body.phone,
      animalType: body.animalType || 'Other',
      location: body.location,
      description: body.description,
      image: body.image || '',
    }, {
      actor: session?.user ? { ...session.user, surface: 'web' } : null,
      source: 'website',
      idempotencyKey,
      prepareImage,
    });
    const report = result.report;
    if (isNativeForm) return nativeFormResponse('Rescue report received', 'Your report was received by LAHIT. Volunteers may not be available immediately or able to respond. For veterinary assistance, call 1962.', 201);
    return NextResponse.json({ success: true, data: { _id: report._id, status: report.status } }, {
      status: result.replayed ? 200 : 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      if (isNativeForm) return nativeFormResponse('Report not submitted', 'The rescue report is too large. Choose a smaller photo and try again.', 413);
      return NextResponse.json({ success: false, error: 'The rescue report is too large.' }, { status: 413 });
    }
    if (isNativeForm) return nativeFormResponse('Report could not be submitted', 'Please try again. For veterinary assistance, call 1962 first.', 500);
    if (error instanceof CaseWorkflowError || error instanceof EvidenceError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code, ...error.details }, { status: error.status });
    }
    if (error instanceof SyntaxError) return NextResponse.json({ success: false, error: 'Submit a valid rescue report.' }, { status: 400 });
    return NextResponse.json({ success: false, error: 'The rescue report could not be submitted. Try again.' }, { status: 500 });
  }
}
