const OPEN_STATUSES = new Set(['new', 'reviewing', 'dispatched']);

export function isStaff(user) {
  return user?.role === 'admin' || user?.role === 'editor';
}

export function isOpenMobileReport(report) {
  return OPEN_STATUSES.has(report?.status);
}

export function canReadMobileReport(report, user) {
  if (isStaff(user)) return true;
  if (user?.role !== 'volunteer') return false;
  const userId = String(user._id || user.id);
  return isOpenMobileReport(report) || String(report.submittedByUserId || '') === userId;
}
