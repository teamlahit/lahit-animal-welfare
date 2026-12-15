export type CaseStatus = 'open' | 'closed' | 'all';
export type CaseView = 'open' | 'submitted';

export function reportsPath(status: CaseStatus, view?: CaseView, cursor?: string | null) {
  const query = new URLSearchParams({ limit: '25' });
  if (status !== 'all') query.set('status', status);
  if (view) query.set('view', view);
  if (cursor) query.set('cursor', cursor);
  return `reports?${query}`;
}
export const threadsPath = 'chat/threads';
export const messagesPathFor = (thread: string) => `chat/threads/${thread}/messages?limit=100`;
export const caseFreshMs = 45_000;
export const threadsFreshMs = 20_000;
