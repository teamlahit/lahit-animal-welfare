export type ChatId = 'team' | 'staff';
export type ChatMarker = { time: number; id: string };
export type UnreadMessage = { id: string; authorId: string; createdAt: string };

export function messageMarker(message: UnreadMessage): ChatMarker {
  return { time: new Date(message.createdAt).getTime() || 0, id: message.id };
}
export function isAfter(a: ChatMarker, b?: ChatMarker) {
  return !b || a.time > b.time || (a.time === b.time && a.id > b.id);
}
export function unreadCount(messages: UnreadMessage[], ownId: string, readThrough?: ChatMarker) {
  return messages.filter(message => message.authorId !== ownId && isAfter(messageMarker(message), readThrough)).length;
}
