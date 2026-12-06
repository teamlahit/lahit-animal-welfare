export const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function endpointFor(path: string) {
  if (!apiBaseUrl) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to connect to LAHIT.');
  const base = `${apiBaseUrl.replace(/\/+$/, '')}/`;
  const endpoint = new URL(path.replace(/^\/+/, ''), base);
  if (!endpoint.pathname.endsWith('/')) endpoint.pathname += '/';
  return endpoint;
}

export async function requestApi(path: string, init: RequestInit = {}) {
  const endpoint = endpointFor(path);
  const localHttp = __DEV__ && endpoint.protocol === 'http:';
  if ((endpoint.protocol !== 'https:' && !localHttp) || endpoint.username || endpoint.password) {
    throw new Error('Use an HTTPS address for the LAHIT API.');
  }

  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(endpoint.toString(), { ...init, headers });
}

export async function responseData<T = any>(response: Response): Promise<T> {
  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    // Convert non-JSON responses into a stable client error below.
  }
  if (!response.ok) {
    const error = payload?.error;
    const message = typeof error === 'string'
      ? error
      : error?.message || 'The LAHIT API request failed. Try again.';
    throw new ApiError(message, response.status, typeof error === 'object' ? error?.code : undefined);
  }
  return payload as T;
}

export async function checkApiConnection() {
  const response = await requestApi('health/');
  const result = await responseData<{ status: string; apiVersion: string }>(response);
  if (result.status !== 'ok' || result.apiVersion !== 'v1') {
    throw new Error('The server did not return the expected LAHIT API response.');
  }
}

export function publicSiteUrl(path: string) {
  if (!apiBaseUrl) return null;
  return new URL(path.replace(/^\/+/, ''), `${new URL(apiBaseUrl).origin}/`).toString();
}
