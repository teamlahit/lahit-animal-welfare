import { revokeMobileSessionWithRefreshToken } from '@/lib/mobile-auth';
import { mobileJson, mobileServerError, readJsonBody } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const body = await readJsonBody(request);
    if (typeof body?.refreshToken === 'string') {
      await revokeMobileSessionWithRefreshToken(body.refreshToken);
    }
    return mobileJson({ success: true });
  } catch {
    return mobileServerError();
  }
}
