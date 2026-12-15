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

export function canKeepCachedRead(error: unknown) {
  return !(error instanceof ApiError) || error.status >= 500 || error.status === 429;
}

function endpointFor(path: string) {
  if (!apiBaseUrl) throw new Error('Set EXPO_PUBLIC_API_BASE_URL to connect to LAHIT.');
  const base = `${apiBaseUrl.replace(/\/+$/, '')}/`;
  const endpoint = new URL(path.replace(/^\/+/, ''), base);
  if (!endpoint.pathname.endsWith('/')) endpoint.pathname += '/';
  return endpoint;
}

async function requestJson(endpoint: URL, init: RequestInit) {
  const localHttp = __DEV__ && endpoint.protocol === 'http:';
  if ((endpoint.protocol !== 'https:' && !localHttp) || endpoint.username || endpoint.password) {
    throw new Error('Use an HTTPS address for the LAHIT API.');
  }

  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (init.signal || (init.method && init.method !== 'GET')) {
    return fetch(endpoint.toString(), { ...init, headers });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(endpoint.toString(), { ...init, headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function requestApi(path: string, init: RequestInit = {}) {
  return requestJson(endpointFor(path), init);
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

export async function requestPublicApi<T>(resource: 'blogs' | 'animals' | 'adoption-inquiries' | 'rescue-reports' | 'volunteers' | 'settings' | 'auth/forgot', body?: object, headers?: HeadersInit) {
  const url = publicSiteUrl(`/api/${resource}/`);
  if (!url) throw new Error('The LAHIT server address is missing.');
  const response = await requestJson(new URL(url), {
    credentials: 'omit',
    headers,
    method: body ? 'POST' : 'GET',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return responseData<T>(response);
}
