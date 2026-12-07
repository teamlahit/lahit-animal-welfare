import { authenticateMobileRequest } from '@/lib/mobile-auth';
import { mobileJson, mobileServerError, mobileUnauthorized } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await authenticateMobileRequest(request);
    if (!auth) return mobileUnauthorized();
    const threads = [{ id: 'team', title: 'LAHIT team', description: 'Shared updates for the whole LAHIT team.' }];
    if (auth.user.role === 'admin' || auth.user.role === 'editor') {
      threads.push({ id: 'staff', title: 'Staff coordination', description: 'Private coordination for admins and co-admins.' });
    }
    return mobileJson({ success: true, data: threads });
  } catch {
    return mobileServerError();
  }
}
