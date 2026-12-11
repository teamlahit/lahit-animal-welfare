import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import RescueReport from '@/models/RescueReport';
import { requireAdmin, unauthorizedResponse } from '@/lib/admin-api';
import { apiErrorResponse } from '@/lib/api-error';
import { applyCaseAction, CaseWorkflowError } from '@/lib/case-service';
import { evidenceImagesForAssets, reportImageForDelivery } from '@/lib/mobile-evidence';

export const dynamic = 'force-dynamic';

export async function PUT(request, { params }) {
  try {
    const session = await requireAdmin();
    if (!session) return unauthorizedResponse();
    const { id } = await params;
    const body = await request.json();
    let action = body.action;
    if (!action) {
      action = {
        reviewing: 'start_review',
        resolved: 'resolve',
        dismissed: 'dismiss',
        duplicate: 'mark_duplicate',
      }[body.status];
      if (!action) return NextResponse.json({ success: false, error: 'Unsupported case update.' }, { status: 400 });
    }
    await connectDB();
    let expectedRevision = body.expectedRevision;
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
      const current = await RescueReport.findById(id).select('revision');
      if (!current) return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
      expectedRevision = Number.isInteger(current.revision) ? current.revision : 0;
    }
    const reason = body.reason || (action === 'dismiss'
      ? 'Dismissed from the rescue inbox.'
      : action === 'mark_duplicate' ? 'Marked duplicate in the rescue inbox.' : '');
    const report = await applyCaseAction(id, {
      ...body,
      action,
      expectedRevision,
      reason,
    }, { ...session.user, surface: 'web' });
    const reportData = report.toObject();
    reportData.image = reportImageForDelivery(reportData.image);
    reportData.evidenceImages = await evidenceImagesForAssets(reportData.evidenceAssetIds || []);
    return NextResponse.json({ success: true, data: reportData });
  } catch (error) {
    if (error instanceof CaseWorkflowError) {
      return NextResponse.json({ success: false, error: error.message, code: error.code, ...error.details }, { status: error.status });
    }
    return apiErrorResponse(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    if (!(await requireAdmin())) return unauthorizedResponse();
    await connectDB();
    const { id } = await params;
    const report = await RescueReport.findByIdAndDelete(id);
    if (!report) return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
