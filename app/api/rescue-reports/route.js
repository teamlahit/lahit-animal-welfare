import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { uploadImageSource } from '@/lib/cloudinary';
import { CaseWorkflowError, createRescueCase } from '@/lib/case-service';
import { evidenceImagesForAssets } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';

function isValidReportImage(image) {
  return !image || (image.startsWith('data:image/') && image.length <= 2_000_000);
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
    await connectDB();
    let body;
    if (isNativeForm) {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    } else {
      body = await request.json();
    }
    const session = await getServerSession(authOptions);
    if (!isValidReportImage(body.image)) {
      if (isNativeForm) return nativeFormResponse('Report not submitted', 'Please choose a valid photo smaller than 2 MB and try again.', 400);
      return NextResponse.json({ success: false, error: 'Please upload a valid rescue photo smaller than 2 MB.' }, { status: 400 });
    }
    const uploadedImage = body.image
      ? await uploadImageSource(body.image, { folder: 'lahit/rescue-reports' })
      : null;
    const result = await createRescueCase({
      reporterName: body.reporterName || body.name,
      reporterEmail: session?.user?.role === 'volunteer' ? session.user.email : body.reporterEmail || '',
      phone: body.phone,
      animalType: body.animalType || 'Other',
      location: body.location,
      description: body.description,
      image: uploadedImage?.secure_url || '',
    }, {
      actor: session?.user ? { ...session.user, surface: 'web' } : null,
      source: 'website',
    });
    const report = result.report;
    if (isNativeForm) return nativeFormResponse('Rescue report received', 'Your report was received by LAHIT. Volunteers may not be available immediately or able to respond. For veterinary assistance, call 1962.', 201);
    return NextResponse.json({ success: true, data: report }, { status: 201 });
  } catch (error) {
    if (isNativeForm) return nativeFormResponse('Report could not be submitted', 'Please try again. For veterinary assistance, call 1962 first.', 500);
    if (error instanceof CaseWorkflowError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code, ...error.details }, { status: error.status });
    }
    return apiErrorResponse(error);
  }
}
