import { readBoundedBody } from '@/lib/bounded-body';

export function mobileJson(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}

export function mobileError(code, message, status = 400, details = {}) {
  return mobileJson({ success: false, error: { code, message, ...details } }, status);
}

export function mobileUnauthorized() {
  return mobileError('unauthorized', 'Sign in to continue.', 401);
}

export function mobileServerError() {
  return mobileError('server_error', 'The request could not be completed. Try again.', 500);
}

export async function readJsonBody(request) {
  try {
    const body = JSON.parse(await readBoundedBody(request, 16_384));
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}
