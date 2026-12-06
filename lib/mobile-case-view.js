import { allowedCaseActions } from '@/lib/case-service';

function isStaff(user) {
  return user?.role === 'admin' || user?.role === 'editor';
}

function canSeeSensitiveCaseDetails(user) {
  if (user?.role === 'admin' || user?.surface === 'web') return true;
  const capabilities = user?.capabilities || user?.mobileCapabilities || [];
  return user?.role === 'editor' && capabilities.includes('cases:dispatch');
}

function isCurrentAcceptedAssignee(report, user) {
  return user?.role === 'volunteer' && report.assignment?.status === 'accepted' &&
    String(report.assignment.volunteerUserId) === String(user._id || user.id);
}

export function toMobileReport(report, user) {
  const staff = isStaff(user);
  const sensitiveStaff = canSeeSensitiveCaseDetails(user);
  const acceptedAssignee = isCurrentAcceptedAssignee(report, user);
  const userId = String(user?._id || user?.id || '');
  const submittedByUser = user?.role === 'volunteer' && String(report.submittedByUserId || '') === userId;
  const assignment = report.assignment ? {
    id: report.assignment.id,
    volunteerUserId: String(report.assignment.volunteerUserId),
    ...(sensitiveStaff && report.assignment.volunteerName ? { volunteerName: report.assignment.volunteerName } : {}),
    status: report.assignment.status,
    offeredAt: report.assignment.offeredAt,
    respondedAt: report.assignment.respondedAt || null,
  } : null;
  const data = {
    id: String(report._id),
    animalType: report.animalType,
    status: report.status,
    location: report.location,
    description: report.description,
    revision: Number.isInteger(report.revision) ? report.revision : 0,
    assignment,
    duplicateOf: report.duplicateOf ? String(report.duplicateOf) : null,
    allowedActions: allowedCaseActions(report, { ...user, surface: user.surface || 'mobile' }),
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
  if ((sensitiveStaff || acceptedAssignee) && report.locationCoordinates) {
    data.locationCoordinates = report.locationCoordinates;
  }
  if (sensitiveStaff || acceptedAssignee || submittedByUser) {
    data.evidenceAssetIds = Array.isArray(report.evidenceAssetIds) ? report.evidenceAssetIds : [];
  }
  if (sensitiveStaff) {
    data.reporter = {
      name: report.reporterName,
      email: report.reporterEmail || '',
      phone: report.phone,
    };
  } else if (acceptedAssignee) {
    data.reporter = { name: report.reporterName, phone: report.phone };
  }
  return data;
}

export function canReadMobileReport(report, user) {
  if (isStaff(user)) return true;
  if (user?.role !== 'volunteer') return false;
  const userId = String(user._id || user.id);
  return String(report.assignedVolunteerId || '') === userId ||
    String(report.submittedByUserId || '') === userId;
}
