import { createHmac } from 'node:crypto';

function getStagingKey() {
  if (process.env.LAHIT_MOBILE_STAGING !== '1') return null;
  const key = process.env.ABLY_API_KEY?.trim();
  return /^[\w-]+\.[\w-]+:[\w-]+$/.test(key || '') ? key : null;
}

function channelFor(threadId) {
  return `lahit:staging:chat:${threadId}`;
}

function signChatToken(key, channel, clientId, capability, server = false) {
  const [keyName, secret] = key.split(':');
  const iat = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ typ: 'JWT', alg: 'HS256', kid: keyName })}.${encode({
    iat,
    exp: iat + (server ? 60 : 300),
    'x-ably-clientId': clientId,
    'x-ably-capability': JSON.stringify({ [channel]: [capability] }),
    ...(server ? { 'x-ably-clientType': 'server' } : {}),
  })}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export function createChatSubscription(threadId, userId) {
  const key = getStagingKey();
  if (!key) return null;
  const channel = channelFor(threadId);
  return { channel, token: signChatToken(key, channel, String(userId), 'subscribe') };
}

export async function publishChatUpdate(threadId) {
  const key = getStagingKey();
  if (!key) return;
  const channel = channelFor(threadId);
  const token = signChatToken(key, channel, 'lahit-staging-server', 'publish', true);

  try {
    const response = await fetch(`https://main.realtime.ably.net/channels/${encodeURIComponent(channel)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'message-added' }),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const code = String(body?.error?.code ?? response.headers.get('x-ably-errorcode') ?? '');
      console.warn('LAHIT staging chat event failed', response.status, /^\d{5}$/.test(code) ? code : '');
    }
  } catch {
    console.warn('LAHIT staging chat event could not be delivered');
  }
}
