export function canReadChatThread(threadId, user) {
  return threadId === 'team' || (threadId === 'staff' && ['admin', 'editor'].includes(user.role));
}

export function safeChatName(name) {
  const value = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  return !value || value.includes('@') ? 'LAHIT team member' : Array.from(value).slice(0, 72).join('');
}

export function chatPushPreview(threadId, message, name) {
  const thread = threadId === 'staff' ? 'Staff coordination' : 'LAHIT team';
  const chars = Array.from(message.text.trim().replace(/\s+/g, ' '));
  return { title: `${safeChatName(name)} · ${thread}`, body: chars.slice(0, 160).join('') + (chars.length > 160 ? '…' : '') };
}
