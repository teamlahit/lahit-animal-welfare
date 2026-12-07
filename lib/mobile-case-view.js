import { allowedCaseActions } from '@/lib/case-service';

const OPEN_STATUSES = new Set(['new', 'reviewing', 'dispatched']);

function isStaff(user) {
  return user?.role === 'admin' || user?.role === 'editor';
}

function canSeeSensitiveCaseDetails(user) {
  if (user?.role === 'admin' || user?.surface === 'web') return true;
  const capabilities = user?.capabilities || user?.mobileCapabilities || [];
  return user?.role === 'editor' && capabilities.includes('cases:dispatch');
}

export function isOpenMobileReport(report) {
  return OPEN_STATUSES.has(report?.status);
}

export function toMobileReport(report, user) {
  const staff = isStaff(user);
  const sensitiveStaff = canSeeSensitiveCaseDetails(user);
  const activeVolunteer = user?.role === 'volunteer' && isOpenMobileReport(report);
  const userId = String(user?._id || user?.id || '');
  const submittedByUser = user?.role === 'volunteer' && String(report.submittedByUserId || '') === userId;
  const data = {
    id: String(report._id),
    animalType: report.animalType,
    status: report.status,
    location: report.location,
    description: report.description,
    revision: Number.isInteger(report.revision) ? report.revision : 0,
    duplicateOf: report.duplicateOf ? String(report.duplicateOf) : null,
    allowedActions: allowedCaseActions(report, { ...user, surface: user.surface || 'mobile' }),
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };

  if ((sensitiveStaff || activeVolunteer) && report.locationCoordinates) {
    data.locationCoordinates = report.locationCoordinates;
  }
  if (sensitiveStaff || activeVolunteer || submittedByUser) {
    data.evidenceAssetIds = Array.isArray(report.evidenceAssetIds) ? report.evidenceAssetIds : [];
  }
  if (sensitiveStaff) {
    data.reporter = {
      name: report.reporterName,
      email: report.reporterEmail || '',
      phone: report.phone,
    };
  } else if (activeVolunteer) {
    data.reporter = { name: report.reporterName, phone: report.phone };
  }
  return data;
}

export function canReadMobileReport(report, user) {
  if (isStaff(user)) return true;
  if (user?.role !== 'volunteer') return false;
  const userId = String(user._id || user.id);
  return isOpenMobileReport(report) || String(report.submittedByUserId || '') === userId;
}
