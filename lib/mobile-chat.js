export function canReadChatThread(threadId, user) {
  return threadId === 'team' || (threadId === 'staff' && ['admin', 'editor'].includes(user.role));
}
