import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import CaseActivity from '@/models/CaseActivity';
import IdempotencyRecord from '@/models/IdempotencyRecord';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';
import RescueReport, { RESCUE_STATUS_TRANSITIONS } from '@/models/RescueReport';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';
import { attachEvidenceAssets, EvidenceError } from '@/lib/mobile-evidence';

const ACTIVE_ASSIGNMENT_STATES = new Set(['offered', 'accepted']);
const VALID_MILESTONES = new Set(['on_scene', 'in_care', 'treatment_update', 'transport', 'other']);
const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export class CaseWorkflowError extends Error {
  constructor(code, message, status = 400, details = {}) {
    super(message);
    this.name = 'CaseWorkflowError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function actorDetails(actor) {
  if (!actor) {
    return { actorUserId: null, actorName: 'Public submission', actorRole: 'public' };
  }
  const actorId = actor._id || actor.id;
  if (!mongoose.isValidObjectId(actorId) || !['admin', 'editor', 'volunteer'].includes(actor.role)) {
    throw new CaseWorkflowError('invalid_actor', 'The signed-in account could not be verified.', 401);
  }
  return {
    actorUserId: actorId,
    actorName: String(actor.name || actor.email || 'LAHIT user').trim().slice(0, 160),
    actorRole: actor.role,
  };
}

function canManageCases(actor) {
  if (actor.role === 'admin') return true;
  if (actor.role === 'editor' && actor.surface === 'web') return true;
  const capabilities = actor.capabilities || actor.mobileCapabilities;
  return actor.role === 'editor' && Array.isArray(capabilities) && capabilities.includes('cases:dispatch');
}

function reportIdOrThrow(value) {
  if (!mongoose.isValidObjectId(value)) {
    throw new CaseWorkflowError('not_found', 'Report not found.', 404);
  }
  return new mongoose.Types.ObjectId(value);
}

function validateRevision(value) {
  if (!Number.isInteger(value) || value < 0) {
    throw new CaseWorkflowError('invalid_revision', 'A valid report revision is required.', 400);
  }
}

function liveAssignment(assignment) {
  return assignment && ACTIVE_ASSIGNMENT_STATES.has(assignment.status);
}

function safeCaseVersion(report, revision) {
  return {
    id: report._id.toString(),
    revision,
    status: report.status,
    assignment: report.assignment ? {
      id: report.assignment.id,
      status: report.assignment.status,
    } : null,
  };
}

export function allowedCaseActions(report, actor) {
  const actions = [];
  if (canManageCases(actor)) {
    if (['new', 'reviewing', 'dispatched'].includes(report.status)) {
      if (report.status === 'new') actions.push('start_review');
      actions.push(liveAssignment(report.assignment) || report.assignedVolunteerId ? 'reassign' : 'assign');
      actions.push('resolve', 'dismiss', 'link_duplicate');
    }
    return actions;
  }

  if (actor?.role !== 'volunteer' || !report.assignment ||
      report.assignment.volunteerUserId.toString() !== String(actor._id || actor.id)) return actions;
  if (report.assignment.status === 'offered') actions.push('accept', 'decline');
  if (report.assignment.status === 'accepted' && ['new', 'reviewing', 'dispatched'].includes(report.status)) {
    actions.push('add_update');
  }
  return actions;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

function digest(value) {
  return createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(canonicalize(value))).digest('hex');
}

function idempotencyContext(actor, operation, key, input) {
  const identity = actorDetails(actor);
  if (!identity.actorUserId) {
    throw new CaseWorkflowError('idempotency_actor_required', 'A signed-in account is required for retry-safe writes.', 401);
  }
  if (typeof key !== 'string' || !/^[A-Za-z0-9._:-]{16,128}$/.test(key)) {
    throw new CaseWorkflowError('invalid_idempotency_key', 'A valid Idempotency-Key header is required.', 400);
  }
  return {
    actorUserId: identity.actorUserId,
    operation,
    keyHash: digest(key),
    requestHash: digest(input),
  };
}

async function findIdempotentResult(context, session = null) {
  if (!context) return null;
  let query = IdempotencyRecord.findOne({
    actorUserId: context.actorUserId,
    operation: context.operation,
    keyHash: context.keyHash,
  });
  if (session) query = query.session(session);
  const record = await query.lean();
  if (!record) return null;
  if (record.requestHash !== context.requestHash) {
    throw new CaseWorkflowError('idempotency_conflict', 'This Idempotency-Key was already used for different request data.', 409);
  }
  let reportQuery = RescueReport.findById(record.resourceId);
  let activityQuery = record.activityId ? CaseActivity.findById(record.activityId) : null;
  if (session) {
    reportQuery = reportQuery.session(session);
    if (activityQuery) activityQuery = activityQuery.session(session);
  }
  const [report, activity] = await Promise.all([
    reportQuery,
    activityQuery || Promise.resolve(null),
  ]);
  if (!report) throw new CaseWorkflowError('idempotency_result_missing', 'The earlier request result is no longer available.', 409);
  return { report, activity, replayed: true };
}

async function saveIdempotencyResult(context, { report, activity }, session) {
  if (!context) return;
  await IdempotencyRecord.create([{
    ...context,
    resourceId: report._id,
    activityId: activity?._id || null,
    expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
  }], { session });
}

async function runIdempotent(context, operation) {
  try {
    return await operation();
  } catch (error) {
    if (!context || error?.code !== 11000) throw error;
    await connectDB();
    const replay = await findIdempotentResult(context);
    if (!replay) throw error;
    return replay;
  }
}

async function inTransaction(work) {
  await connectDB();
  await Promise.all([CaseActivity.init(), IdempotencyRecord.init(), MobileEvidenceUpload.init()]);
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (error?.code === 112 || error?.code === 251 || error?.hasErrorLabel?.('TransientTransactionError')) {
      throw new CaseWorkflowError('revision_conflict', 'This report changed. Reload it and try again.', 409);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

async function readCase(reportId, session) {
  const report = await RescueReport.findById(reportId).session(session);
  if (!report) throw new CaseWorkflowError('not_found', 'Report not found.', 404);
  return report;
}

async function updateWithActivity(report, expectedRevision, changes, activity, session) {
  validateRevision(expectedRevision);
  const currentRevision = Number.isInteger(report.revision) ? report.revision : 0;
  if (expectedRevision !== currentRevision) {
    throw new CaseWorkflowError('revision_conflict', 'This report changed. Reload it and try again.', 409, {
      currentRevision,
      current: safeCaseVersion(report, currentRevision),
    });
  }

  const revisionCondition = expectedRevision === 0
    ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
    : { revision: expectedRevision };
  const updated = await RescueReport.findOneAndUpdate(
    { _id: report._id, ...revisionCondition },
    { $set: { ...changes, updatedAt: new Date() }, $inc: { revision: 1 } },
    { new: true, runValidators: true, session },
  );
  if (!updated) {
    throw new CaseWorkflowError('revision_conflict', 'This report changed. Reload it and try again.', 409, {
      currentRevision: expectedRevision + 1,
      current: { id: report._id.toString(), revision: expectedRevision + 1 },
    });
  }

  const [createdActivity] = await CaseActivity.create([{
    reportId: report._id,
    ...actorDetails(activity.actor),
    type: activity.type,
    audience: activity.audience || 'staff',
    assignmentId: activity.assignmentId || null,
    volunteerUserId: activity.volunteerUserId || null,
    previousStatus: activity.previousStatus ?? report.status,
    nextStatus: activity.nextStatus ?? updated.status,
    canonicalReportId: activity.canonicalReportId || null,
    reason: activity.reason || '',
    note: activity.note || '',
    milestone: activity.milestone || null,
    assetIds: activity.assetIds || [],
    revision: updated.revision,
  }], { session });

  return { report: updated, activity: createdActivity };
}

async function findEligibleVolunteer(volunteerUserId, session) {
  if (!mongoose.isValidObjectId(volunteerUserId)) {
    throw new CaseWorkflowError('invalid_volunteer', 'Choose an approved volunteer.', 422);
  }
  const user = await User.findOne({ _id: volunteerUserId, role: 'volunteer', isActive: { $ne: false } }).session(session);
  if (!user) throw new CaseWorkflowError('invalid_volunteer', 'Choose an approved volunteer.', 422);
  const application = await Volunteer.findOne({ email: user.email.toLowerCase(), status: 'approved' })
    .select('_id')
    .session(session);
  if (!application) throw new CaseWorkflowError('invalid_volunteer', 'Choose an approved volunteer.', 422);
  return user;
}

export async function createRescueCase(input, { actor = null, source = 'website', idempotencyKey = null } = {}) {
  if (!['website', 'mobile', 'candidate'].includes(source)) {
    throw new CaseWorkflowError('invalid_source', 'The report source is invalid.', 400);
  }
  const creator = actorDetails(actor);
  const reporterName = String(input?.reporterName || '').trim();
  const phone = String(input?.phone || '').trim();
  const location = String(input?.location || '').trim();
  const description = String(input?.description || '').trim();
  const reporterEmail = String(input?.reporterEmail || '').trim().toLowerCase();
  const animalType = input?.animalType || 'Other';
  if (!reporterName || reporterName.length > 160 || !phone || phone.length < 5 || phone.length > 40 ||
      location.length < 3 || location.length > 500 || description.length < 5 || description.length > 5000 ||
      !['Dog', 'Cat', 'Cow', 'Bird', 'Other'].includes(animalType) ||
      (reporterEmail && (reporterEmail.length > 254 || !/^\S+@\S+\.\S+$/.test(reporterEmail)))) {
    throw new CaseWorkflowError('invalid_report', 'Check the reporter, animal, location, and description fields.', 422);
  }
  const assetIds = Array.isArray(input?.assetIds) ? input.assetIds : [];
  if ((input?.assetIds !== undefined && !Array.isArray(input.assetIds)) || assetIds.length > 3) {
    throw new CaseWorkflowError('invalid_asset_ids', 'Choose up to three valid rescue photos.', 422);
  }
  if ((assetIds.length || input?.draftId) && source !== 'mobile') {
    throw new CaseWorkflowError('invalid_asset_ids', 'Evidence uploads are available only from the signed-in mobile app.', 422);
  }
  if (assetIds.length && (
    !creator.actorUserId || typeof input.draftId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.draftId)
  )) {
    throw new CaseWorkflowError('invalid_asset_ids', 'The photo upload is not linked to this report draft.', 422);
  }
  if (input?.locationCoordinates && (
    input.locationCoordinates.type !== 'Point' ||
    !Array.isArray(input.locationCoordinates.coordinates) ||
    input.locationCoordinates.coordinates.length !== 2 ||
    !input.locationCoordinates.coordinates.every(Number.isFinite) ||
    input.locationCoordinates.coordinates[0] < -180 || input.locationCoordinates.coordinates[0] > 180 ||
    input.locationCoordinates.coordinates[1] < -90 || input.locationCoordinates.coordinates[1] > 90
  )) {
    throw new CaseWorkflowError('invalid_location', 'The location pin is invalid.', 422);
  }

  const idempotency = idempotencyKey
    ? idempotencyContext(actor, 'report_create', idempotencyKey, input)
    : null;
  return runIdempotent(idempotency, () => inTransaction(async (session) => {
    const replay = await findIdempotentResult(idempotency, session);
    if (replay) return replay;
    const evidenceAssetIds = assetIds.length ? await attachEvidenceAssets({
      assetIds,
      ownerUserId: creator.actorUserId,
      purpose: 'report_evidence',
      draftId: input.draftId,
      session,
    }).catch((error) => {
      if (error instanceof EvidenceError) throw new CaseWorkflowError(error.code, error.message, error.status);
      throw error;
    }) : [];
    const [report] = await RescueReport.create([{
      source,
      submittedByUserId: creator.actorUserId,
      reporterName,
      reporterEmail,
      phone,
      animalType,
      location,
      description,
      image: source !== 'mobile' ? (input.image || '') : '',
      evidenceAssetIds,
      locationCoordinates: input.locationCoordinates,
      status: 'new',
      revision: 1,
    }], { session });
    const [activity] = await CaseActivity.create([{
      reportId: report._id,
      ...creator,
      type: 'report_created',
      audience: 'staff',
      previousStatus: null,
      nextStatus: 'new',
      revision: report.revision,
    }], { session });
    const result = { report, activity, replayed: false };
    await saveIdempotencyResult(idempotency, result, session);
    return result;
  }));
}

export async function applyCaseAction(reportIdValue, input, actor) {
  const reportId = reportIdOrThrow(reportIdValue);
  const actorInfo = actorDetails(actor);
  const action = input?.action;
  const expectedRevision = input?.expectedRevision;
  validateRevision(expectedRevision);
  if (!['start_review', 'assign', 'reassign', 'accept', 'decline', 'resolve', 'dismiss', 'mark_duplicate', 'link_duplicate'].includes(action)) {
    throw new CaseWorkflowError('invalid_action', 'Choose a supported case action.', 400);
  }

  return inTransaction(async (session) => {
    const report = await readCase(reportId, session);
    const base = { actor, previousStatus: report.status };
    let changes = {};
    let event;

    if (action === 'start_review') {
      if (!canManageCases(actor)) throw new CaseWorkflowError('forbidden', 'Only staff can start case review.', 403);
      if (report.status !== 'new') throw new CaseWorkflowError('invalid_transition', 'Only a new case can be moved into review.', 409);
      changes = { status: 'reviewing' };
      event = { ...base, type: 'review_started', audience: 'case_team', nextStatus: 'reviewing' };
    } else if (action === 'assign' || action === 'reassign') {
      if (!canManageCases(actor)) throw new CaseWorkflowError('forbidden', 'You cannot assign rescue cases.', 403);
      const hasAssignment = liveAssignment(report.assignment) || Boolean(report.assignedVolunteerId);
      if (action === 'assign' && hasAssignment) {
        throw new CaseWorkflowError('assignment_exists', 'This case already has an assignee. Use reassign.', 409);
      }
      if (action === 'reassign' && !hasAssignment) {
        throw new CaseWorkflowError('assignment_missing', 'This case has no current assignee. Use assign.', 409);
      }
      if (!['new', 'reviewing', 'dispatched'].includes(report.status)) {
        throw new CaseWorkflowError('invalid_transition', 'Closed cases cannot be assigned.', 409);
      }
      const volunteer = await findEligibleVolunteer(input.volunteerUserId, session);
      const assignmentId = randomUUID();
      const now = new Date();
      changes = {
        status: report.status === 'new' ? 'reviewing' : report.status,
        assignedVolunteerId: volunteer._id,
        assignment: {
          id: assignmentId,
          volunteerUserId: volunteer._id,
          assignedByUserId: actorInfo.actorUserId,
          status: 'offered',
          offeredAt: now,
          respondedAt: null,
          endedAt: null,
        },
      };
      event = {
        ...base,
        type: action === 'assign' ? 'assigned' : 'reassigned',
        audience: 'case_team',
        assignmentId,
        volunteerUserId: volunteer._id,
        nextStatus: changes.status,
      };
    } else if (action === 'accept' || action === 'decline') {
      if (actor.role !== 'volunteer') throw new CaseWorkflowError('forbidden', 'Only the offered volunteer can respond.', 403);
      const assignment = report.assignment;
      if (!assignment || assignment.id !== input.assignmentId ||
          assignment.volunteerUserId.toString() !== actorInfo.actorUserId.toString() ||
          assignment.status !== 'offered') {
        throw new CaseWorkflowError('stale_assignment', 'This offer is no longer available. Refresh the case.', 409);
      }
      const now = new Date();
      changes = {
        assignment: { ...assignment.toObject(), status: action === 'accept' ? 'accepted' : 'declined', respondedAt: now },
        ...(action === 'decline' ? { assignedVolunteerId: null } : {}),
      };
      event = {
        ...base,
        type: action === 'accept' ? 'offer_accepted' : 'offer_declined',
        audience: 'case_team',
        assignmentId: assignment.id,
        volunteerUserId: actorInfo.actorUserId,
        nextStatus: report.status,
        reason: input.reason,
      };
    } else {
      if (!canManageCases(actor)) throw new CaseWorkflowError('forbidden', 'Only staff can close or link rescue cases.', 403);
      if (!['new', 'reviewing', 'dispatched'].includes(report.status)) {
        throw new CaseWorkflowError('invalid_transition', 'This case is already closed.', 409);
      }

      if (action === 'resolve' || action === 'dismiss') {
        const nextStatus = action === 'resolve' ? 'resolved' : 'dismissed';
        if (!RESCUE_STATUS_TRANSITIONS[report.status]?.includes(nextStatus)) {
          throw new CaseWorkflowError('invalid_transition', 'This case cannot move to that status.', 409);
        }
        if (action === 'dismiss' && String(input.reason || '').trim().length < 3) {
          throw new CaseWorkflowError('reason_required', 'Add a short reason before dismissing this case.', 422);
        }
        changes = {
          status: nextStatus,
          ...endAssignment(report),
        };
        event = {
          ...base,
          type: nextStatus,
          audience: 'case_team',
          assignmentId: report.assignment?.id,
          volunteerUserId: report.assignedVolunteerId,
          nextStatus,
          reason: input.reason,
        };
      } else if (action === 'mark_duplicate') {
        changes = {
          status: 'duplicate',
          duplicateOf: null,
          ...endAssignment(report),
        };
        event = {
          ...base,
          type: 'duplicate_marked',
          audience: 'case_team',
          assignmentId: report.assignment?.id,
          volunteerUserId: report.assignedVolunteerId,
          nextStatus: 'duplicate',
          reason: input.reason || 'Marked duplicate in the rescue inbox.',
        };
      } else {
        if (!mongoose.isValidObjectId(input.canonicalReportId) || input.canonicalReportId === report._id.toString()) {
          throw new CaseWorkflowError('invalid_duplicate_target', 'Choose a different canonical case.', 422);
        }
        if (String(input.reason || '').trim().length < 3) {
          throw new CaseWorkflowError('reason_required', 'Add a short reason for linking this duplicate.', 422);
        }
        const canonical = await RescueReport.findById(input.canonicalReportId).select('_id status duplicateOf').session(session);
        if (!canonical || canonical.status === 'duplicate' || canonical.duplicateOf) {
          throw new CaseWorkflowError('invalid_duplicate_target', 'Choose an existing non-duplicate case.', 422);
        }
        changes = {
          status: 'duplicate',
          duplicateOf: canonical._id,
          ...endAssignment(report),
        };
        event = {
          ...base,
          type: 'duplicate_linked',
          audience: 'case_team',
          assignmentId: report.assignment?.id,
          volunteerUserId: report.assignedVolunteerId,
          canonicalReportId: canonical._id,
          nextStatus: 'duplicate',
          reason: input.reason,
        };
      }
    }

    const result = await updateWithActivity(report, expectedRevision, changes, event, session);
    return result.report;
  });
}

export async function addCaseUpdate(reportIdValue, input, actor, idempotencyKey) {
  const reportId = reportIdOrThrow(reportIdValue);
  const actorInfo = actorDetails(actor);
  validateRevision(input?.expectedRevision);
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  const milestone = input.milestone || null;
  const assetIds = Array.isArray(input.assetIds) ? input.assetIds : [];
  if (!note && !milestone && !assetIds.length) {
    throw new CaseWorkflowError('empty_update', 'Add a note, milestone, or photo before saving.', 422);
  }
  if (note.length > 5000 || (milestone && !VALID_MILESTONES.has(milestone)) || assetIds.length > 3) {
    throw new CaseWorkflowError('invalid_update', 'The update details are invalid.', 422);
  }
  if ((input.assetIds !== undefined && !Array.isArray(input.assetIds)) || assetIds.length > 3) {
    throw new CaseWorkflowError('invalid_update', 'Choose up to three photos for this update.', 422);
  }

  const idempotency = idempotencyContext(actor, 'report_update', idempotencyKey, { reportId: reportId.toString(), ...input });
  return runIdempotent(idempotency, () => inTransaction(async (session) => {
    const replay = await findIdempotentResult(idempotency, session);
    if (replay) return replay;
    const report = await readCase(reportId, session);
    const isStaff = canManageCases(actor);
    const assignment = report.assignment;
    const isCurrentAssignee = actor.role === 'volunteer' && assignment?.status === 'accepted' &&
      assignment.volunteerUserId.toString() === actorInfo.actorUserId.toString();
    if (!isStaff && !isCurrentAssignee) {
      throw new CaseWorkflowError('forbidden', 'Only staff or the volunteer with an accepted assignment can add an update.', 403);
    }
    if (!['new', 'reviewing', 'dispatched'].includes(report.status)) {
      throw new CaseWorkflowError('invalid_transition', 'Updates cannot be added to a closed case.', 409);
    }
    const result = await updateWithActivity(report, input.expectedRevision, {}, {
      actor,
      type: milestone && !note ? 'milestone_added' : 'note_added',
      audience: 'case_team',
      assignmentId: assignment?.id,
      volunteerUserId: assignment?.volunteerUserId,
      note,
      milestone,
      assetIds,
    }, session);
    if (assetIds.length) {
      try {
        await attachEvidenceAssets({
          assetIds,
          ownerUserId: actorInfo.actorUserId,
          purpose: 'case_update',
          reportId: report._id,
          assignmentId: assignment?.id || null,
          session,
        });
      } catch (error) {
        if (error instanceof EvidenceError) throw new CaseWorkflowError(error.code, error.message, error.status);
        throw error;
      }
    }
    await saveIdempotencyResult(idempotency, result, session);
    return result;
  }));
}

function endAssignment(report) {
  if (!report.assignment) return { assignedVolunteerId: null };
  return {
    assignedVolunteerId: null,
    assignment: {
      ...report.assignment.toObject(),
      status: 'ended',
      endedAt: new Date(),
    },
  };
}
