import { authenticateMobileRequest, publicMobileUser } from '@/lib/mobile-auth';
import { mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    return mobileJson({ success: true, data: publicMobileUser(auth.user) });
  } catch {
    return mobileServerError();
  }
}
