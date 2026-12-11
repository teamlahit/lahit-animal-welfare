import { NextResponse } from 'next/server';

const allowedOrigins = new Set([
  'http://localhost:8081',
  'http://127.0.0.1:8081',
]);

const publicIntakeMethods = new Map([
  ['/api/animals', 'GET'],
  ['/api/adoption-inquiries', 'POST'],
  ['/api/rescue-reports', 'POST'],
]);

const corsHeaders = {
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Authorization, Content-Type, Idempotency-Key',
  'Access-Control-Max-Age': '600',
  Vary: 'Origin',
};

export function proxy(request) {
  if (process.env.LAHIT_MOBILE_STAGING !== '1') return NextResponse.next();

  const origin = request.headers.get('origin');
  const pathname = request.nextUrl.pathname;
  const isMobileApi = pathname.startsWith('/api/mobile/v1/');
  const publicMethod = publicIntakeMethods.get(pathname.replace(/\/+$/, ''));
  const method = request.method === 'OPTIONS' ? request.headers.get('access-control-request-method') : request.method;
  const isPublicIntake = publicMethod && method === publicMethod;
  if ((!isMobileApi && !isPublicIntake) || !origin || !allowedOrigins.has(origin)) {
    if (isMobileApi && request.method === 'OPTIONS') {
      return new Response(null, { status: 403 });
    }
    return NextResponse.next();
  }

  const headers = {
    ...corsHeaders,
    ...(isPublicIntake ? { 'Access-Control-Allow-Methods': `${publicMethod}, OPTIONS` } : {}),
    'Access-Control-Allow-Origin': origin,
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  const response = NextResponse.next();
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: ['/api/mobile/v1/:path*', '/api/animals', '/api/adoption-inquiries', '/api/rescue-reports'],
};
