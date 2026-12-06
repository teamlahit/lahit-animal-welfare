import { rotateMobileSession } from '@/lib/mobile-auth';
import { mobileError, mobileJson, mobileServerError, readJsonBody } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const body = await readJsonBody(request);
    if (typeof body?.refreshToken !== 'string') {
      return mobileError('invalid_request', 'A refresh token is required.', 400);
    }
    const session = await rotateMobileSession(body.refreshToken);
    if (!session) return mobileError('invalid_refresh_token', 'Your session has expired. Sign in again.', 401);
    return mobileJson({ success: true, ...session });
  } catch {
    return mobileServerError();
  }
}
