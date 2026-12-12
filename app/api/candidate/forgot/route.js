import { requestPasswordReset } from '@/lib/password-reset-request';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  return requestPasswordReset(request, true);
}
