import { randomUUID } from 'node:crypto';

const databaseUri = process.env.MONGODB_URI ?? '';
const databaseUriPattern = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/lahit_mobile_staging(?:\?[^#]*)?$/;
const seedPassword = process.env.LAHIT_MOBILE_STAGING_SEED_PASSWORD;
const origin = process.env.MOBILE_STAGING_E2E_API_ORIGIN || 'http://127.0.0.1:3100';

if (process.env.LAHIT_MOBILE_STAGING !== '1' || !databaseUriPattern.test(databaseUri)) {
  console.error('Refusing E2E run: set LAHIT_MOBILE_STAGING=1 and use the lahit_mobile_staging database URI.');
  process.exit(1);
}
if (!seedPassword || seedPassword.length < 14) {
  console.error('Set LAHIT_MOBILE_STAGING_SEED_PASSWORD to the staging fixture password.');
  process.exit(1);
}
let apiOrigin;
try {
  apiOrigin = new URL(origin);
} catch {
  console.error('MOBILE_STAGING_E2E_API_ORIGIN must be a valid local or staging URL.');
  process.exit(1);
}
if (!['127.0.0.1', 'localhost', 'lahit-mobile-staging.vercel.app'].includes(apiOrigin.hostname)) {
  console.error('Refusing E2E run against an unapproved host. Use local staging API or lahit-mobile-staging.vercel.app.');
  process.exit(1);
}

const api = new URL('/api/mobile/v1/', apiOrigin);
const passed = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path, { token, expectedStatus = 200, ...init } = {}) {
  const response = await fetch(new URL(path, api), {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => null);
  assert(response.status === expectedStatus,
    `${init.method || 'GET'} ${path} returned ${response.status}; expected ${expectedStatus}. ${body?.error?.message || ''}`);
  return body;
}

async function loginSession(email) {
  const response = await request('auth/login', {
    method: 'POST',
    expectedStatus: 200,
    body: JSON.stringify({ email, password: seedPassword }),
  });
  assert(response.success && response.accessToken, `Login failed for fixture ${email}.`);
  assert(response.refreshToken, `Refresh token missing for fixture ${email}.`);
  return response;
}

async function login(email) {
  return (await loginSession(email)).accessToken;
}

async function run() {
  const adminToken = await login('admin@lahit-mobile.test');
  const coAdminToken = await login('co-admin@lahit-mobile.test');
  const limitedCoAdminToken = await login('limited-co-admin@lahit-mobile.test');
  const volunteerOneToken = await login('volunteer-one@lahit-mobile.test');
  const volunteerTwoToken = await login('volunteer-two@lahit-mobile.test');
  passed.push('all seeded roles can sign in');

  const oldSession = await loginSession('volunteer-two@lahit-mobile.test');
  const refreshed = await request('auth/refresh', {
    method: 'POST', body: JSON.stringify({ refreshToken: oldSession.refreshToken }),
  });
  await request('me', { token: refreshed.accessToken });
  await request('auth/logout', {
    method: 'POST', body: JSON.stringify({ refreshToken: oldSession.refreshToken }),
  });
  await request('me', { token: refreshed.accessToken, expectedStatus: 401 });
  await request('auth/refresh', {
    method: 'POST', expectedStatus: 401, body: JSON.stringify({ refreshToken: refreshed.refreshToken }),
  });
  passed.push('sign-out revokes a rotated session even if the device still has the previous token');

  const volunteerThreads = await request('chat/threads', { token: volunteerOneToken });
  const staffThreads = await request('chat/threads', { token: coAdminToken });
  assert(volunteerThreads.data?.some((thread) => thread.id === 'team') &&
    !volunteerThreads.data?.some((thread) => thread.id === 'staff'), 'Volunteer chat visibility is incorrect.');
  assert(staffThreads.data?.some((thread) => thread.id === 'staff'), 'Authorized staff cannot see the staff chat.');
  const chatMessage = 'Synthetic E2E message in the shared volunteer and staff channel.';
  await request('chat/threads/team/messages', {
    token: volunteerOneToken,
    method: 'POST',
    expectedStatus: 201,
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ text: chatMessage }),
  });
  const sharedMessages = await request('chat/threads/team/messages', { token: volunteerTwoToken });
  assert(sharedMessages.data?.some((message) => message.text === chatMessage), 'A second volunteer cannot see the shared team chat.');
  await request('chat/threads/team/messages', {
    token: volunteerOneToken,
    method: 'POST',
    expectedStatus: 422,
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ text: 'Do not expose reporter phone +12025550177 in shared chat.' }),
  });
  await request('chat/threads/staff/messages', { token: volunteerOneToken, expectedStatus: 403 });
  passed.push('REST chat shares team messages, restricts staff chat, and blocks contact details');

  const createResponse = await request('reports', {
    token: volunteerOneToken,
    method: 'POST',
    expectedStatus: 201,
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({
      reporterName: 'Synthetic E2E Reporter',
      reporterEmail: 'synthetic-e2e@lahit-mobile.test',
      phone: '+12025550177',
      animalType: 'Dog',
      location: `Synthetic E2E location ${new Date().toISOString()}`,
      description: 'SYNTHETIC E2E CASE. This test report is not a real rescue request.',
    }),
  });
  const caseId = createResponse.data?.id;
  assert(caseId && createResponse.data.status === 'new', 'The synthetic report was not created as open.');
  passed.push('volunteer report creates an open synthetic case');

  const secondVolunteerCases = await request('reports?view=open&status=open&limit=100', { token: volunteerTwoToken });
  assert(secondVolunteerCases.data?.some((report) => report.id === caseId), 'A second volunteer cannot see the shared open case.');
  const volunteerDetail = await request(`reports/${caseId}`, { token: volunteerTwoToken });
  assert(volunteerDetail.data?.reporter?.phone === '+12025550177', 'An active volunteer cannot see the open case reporter phone.');
  assert(!volunteerDetail.data?.allowedActions?.some((action) => ['assign', 'reassign', 'accept', 'decline'].includes(action)),
    'The mobile app still exposes assignment actions.');
  await request(`reports/${caseId}/actions`, {
    token: volunteerTwoToken,
    method: 'POST',
    expectedStatus: 400,
    body: JSON.stringify({ action: 'accept', expectedRevision: volunteerDetail.data.revision }),
  });
  passed.push('any active volunteer sees open cases and reporter phone');

  const updateResponse = await request(`reports/${caseId}/updates`, {
    token: volunteerTwoToken,
    method: 'POST',
    expectedStatus: 201,
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({
      expectedRevision: volunteerDetail.data.revision,
      note: 'Synthetic E2E progress update from Volunteer Two.',
      milestone: 'on_scene',
    }),
  });
  assert(updateResponse.report?.revision === volunteerDetail.data.revision + 1, 'The volunteer update did not advance the case revision.');
  const activity = await request(`reports/${caseId}/activity`, { token: volunteerOneToken });
  assert(activity.data?.some((entry) => entry.note === 'Synthetic E2E progress update from Volunteer Two.'), 'The update is missing from the case timeline.');
  passed.push('any active volunteer can add a case update and timeline records it');

  await request(`reports/${caseId}/actions`, {
    token: volunteerTwoToken,
    method: 'POST',
    expectedStatus: 403,
    body: JSON.stringify({ action: 'close', expectedRevision: updateResponse.report.revision }),
  });
  await request(`reports/${caseId}/actions`, {
    token: limitedCoAdminToken,
    method: 'POST',
    expectedStatus: 403,
    body: JSON.stringify({ action: 'close', expectedRevision: updateResponse.report.revision }),
  });
  passed.push('volunteers and co-admins without cases:dispatch cannot close cases');

  const closeResponse = await request(`reports/${caseId}/actions`, {
    token: coAdminToken,
    method: 'POST',
    body: JSON.stringify({ action: 'close', expectedRevision: updateResponse.report.revision }),
  });
  assert(closeResponse.data?.status === 'resolved', 'An authorized co-admin could not close the case.');
  const adminView = await request(`reports/${caseId}`, { token: adminToken });
  assert(adminView.data?.reporter?.phone === '+12025550177', 'Staff lost access to closed case contact details.');
  passed.push('authorized co-admin closes case and staff retains contact access');

  const reporterVolunteerView = await request(`reports/${caseId}`, { token: volunteerOneToken });
  assert(!reporterVolunteerView.data?.reporter, 'Reporter contact details remained visible to a volunteer after closure.');
  assert(!reporterVolunteerView.data?.allowedActions?.includes('add_update'), 'A volunteer can still update a closed case.');
  await request(`reports/${caseId}`, { token: volunteerTwoToken, expectedStatus: 404 });
  await request(`reports/${caseId}/updates`, {
    token: volunteerOneToken,
    method: 'POST',
    expectedStatus: 409,
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ expectedRevision: closeResponse.data.revision, note: 'This update must be rejected after closure.' }),
  });
  const openAfterClose = await request('reports?view=open&status=open&limit=100', { token: volunteerTwoToken });
  assert(!openAfterClose.data?.some((report) => report.id === caseId), 'A closed case remained in the volunteer open list.');
  passed.push('closure hides reporter contact, blocks volunteer access and removes case from open list');

  for (const check of passed) console.log(`PASS ${check}`);
  console.log(`Staging E2E passed (${passed.length} checks). Synthetic case: ${caseId}`);
}

try {
  await run();
} catch (error) {
  const cause = error?.cause?.code
    ? ` (${error.cause.code}: ${error.cause.message || 'network request failed'})`
    : '';
  console.error(`Staging E2E failed: ${error.message}${cause}`);
  process.exitCode = 1;
}
