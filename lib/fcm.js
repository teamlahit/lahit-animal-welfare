import { createSign } from 'node:crypto';

const googleTokenUrl = 'https://oauth2.googleapis.com/token';
let cachedToken;
let pendingToken;

export function mobilePushEnabled() {
  return process.env.LAHIT_MOBILE_PUSH_ENABLED === '1' || process.env.LAHIT_MOBILE_STAGING === '1';
}

function credentials() {
  if (!mobilePushEnabled()) return null;
  try {
    const value = JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON ?? '');
    if (value.type !== 'service_account' || !/^[a-z][a-z0-9-]{4,29}$/.test(value.project_id) ||
        typeof value.client_email !== 'string' || !value.client_email.endsWith('.gserviceaccount.com') ||
        typeof value.private_key !== 'string' || !value.private_key.startsWith('-----BEGIN PRIVATE KEY-----')) return null;
    return value;
  } catch {
    return null;
  }
}

export function mobilePushConfigured() {
  return !!credentials();
}

async function requestAccessToken(account) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const encode = (object) => Buffer.from(JSON.stringify(object)).toString('base64url');
  const unsigned = [encode({ alg: 'RS256', typ: 'JWT' }), encode({
    iss: account.client_email, aud: googleTokenUrl, iat: issuedAt, exp: issuedAt + 3600,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
  })].join('.');
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
  const result = await fetch(googleTokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) throw new Error('FCM authentication failed');
  const body = await result.json();
  if (typeof body.access_token !== 'string' || !Number.isFinite(body.expires_in)) throw new Error('Invalid FCM credentials response');
  cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in - 60) * 1000 };
  return cachedToken.value;
}

function accessToken(account) {
  if (cachedToken?.expiresAt > Date.now()) return Promise.resolve(cachedToken.value);
  pendingToken ??= requestAccessToken(account).finally(() => { pendingToken = null; });
  return pendingToken;
}

export async function sendMobilePush(message) {
  const account = credentials();
  if (!account) return 'retry';
  try {
    const token = await accessToken(account);
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return 'sent';
    const body = await response.json().catch(() => null);
    const code = body?.error?.details?.find((entry) => entry?.['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError')?.errorCode;
    if (code === 'UNREGISTERED') return 'unregistered';
    if (response.status === 401) cachedToken = null;
    console.warn('LAHIT push rejected', response.status);
    return 'retry';
  } catch {
    console.warn('LAHIT push unavailable');
    return 'retry';
  }
}
