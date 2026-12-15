import { ApiError } from './api';

const messages: Record<string, string> = {
  invalid_credentials: 'That email or password is incorrect. Check your details and try again.',
  account_unavailable: 'Your account can’t sign in right now. Ask the Lahit team to check your access.',
  invalid_reply: 'That message is no longer available. Choose another message to reply to.',
  contact_details_not_allowed: 'Keep phone numbers and email addresses in the case contact card.',
  idempotency_conflict: 'This may have already been sent. Refresh before trying again.',
  invalid_refresh_token: 'Your session ended. Sign in again to continue.',
};

export function friendlyError(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.code && Object.hasOwn(messages, error.code)) return messages[error.code];
    if (error.status === 401) return 'Please sign in again to continue.';
    if (error.status === 403) return 'Your account doesn’t have access to this. Contact the Lahit team if you need help.';
    if (error.status === 404) return 'This is no longer available. Go back and refresh the list.';
    if (error.status === 429) return 'There have been too many attempts. Wait a moment and try again.';
  }
  if (error instanceof TypeError || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) {
    return 'Couldn’t connect. Check your internet connection and try again.';
  }
  return fallback;
}
