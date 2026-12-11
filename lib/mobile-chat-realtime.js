import { createHmac } from 'node:crypto';

function getStagingKey() {
  if (process.env.LAHIT_MOBILE_STAGING !== '1') return null;
  const key = process.env.ABLY_API_KEY?.trim();
  return /^[\w-]+\.[\w-]+:[\w-]+$/.test(key || '') ? key : null;
}

function channelFor(threadId) {
  return `lahit:staging:chat:${threadId}`;
}

export function createChatSubscription(threadId, userId) {
  const key = getStagingKey();
  if (!key) return null;
  const [keyName, secret] = key.split(':');
  const channel = channelFor(threadId);
  const iat = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ typ: 'JWT', alg: 'HS256', kid: keyName })}.${encode({
    iat,
    exp: iat + 300,
    'x-ably-clientId': String(userId),
    'x-ably-capability': JSON.stringify({ [channel]: ['subscribe'] }),
  })}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  return { channel, token: `${unsigned}.${signature}` };
}

export async function publishChatUpdate(threadId) {
  const key = getStagingKey();
  if (!key) return;

  try {
    const response = await fetch(`https://rest.ably.io/channels/${encodeURIComponent(channelFor(threadId))}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(key).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'message-added' }),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) console.warn('LAHIT staging chat event failed', response.status);
  } catch {
    console.warn('LAHIT staging chat event could not be delivered');
  }
}
