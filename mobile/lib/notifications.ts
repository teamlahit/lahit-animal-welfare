import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { apiBaseUrl } from './api';
import { createNotificationStore, type NotificationPreferences, type NotificationState } from './notification-store';

export const notificationCategories = {
  newRescue: { label: 'New rescue reports', detail: 'New cases your team can review.', channel: 'rescue-reports' },
  caseUpdate: { label: 'Case updates', detail: 'Updates on cases you can access and are involved in.', channel: 'case-updates' },
  chat: { label: 'Chat messages', detail: 'New messages in your team or staff chats.', channel: 'team-messages' },
} as const;

type ApiFetch = <T>(path: string, init?: RequestInit) => Promise<T>;
type DeviceResponse = { data: NotificationState };

const installationKey = 'lahit.mobile.push.installation';
const categories = Object.values(notificationCategories);
let installationId: Promise<string> | undefined;

export const notificationSettingsAvailable = Platform.OS === 'android' && Constants.expoConfig?.extra?.pushSettings === true;
export const firebaseInBuild = notificationSettingsAvailable && Constants.expoConfig?.extra?.firebaseConfigured === true;

function getInstallationId() {
  installationId ??= (async () => {
    const saved = await SecureStore.getItemAsync(installationKey);
    if (saved) return saved;
    const id = randomUUID();
    await SecureStore.setItemAsync(installationKey, id);
    return id;
  })().catch((error) => {
    installationId = undefined;
    throw error;
  });
  return installationId;
}

function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  return work(controller.signal).finally(() => clearTimeout(timer));
}

let channelSetup: Promise<unknown> | undefined;
let deviceToken: string | undefined;
let tokenRequest: Promise<string> | undefined;

function getNativeToken() {
  if (deviceToken) return Promise.resolve(deviceToken);
  if (tokenRequest) return tokenRequest;
  const request = Notifications.getDevicePushTokenAsync().then((token) => {
    if (token.type !== 'android' || typeof token.data !== 'string') throw new Error('Android could not connect push alerts.');
    deviceToken ??= token.data;
    return deviceToken;
  });
  const pending = request.finally(() => {
    if (tokenRequest === pending) tokenRequest = undefined;
  });
  tokenRequest = pending;
  return pending;
}

async function getRegistration(askPermission: boolean, rotatedToken?: string) {
  if (rotatedToken) deviceToken = rotatedToken;
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && !askPermission) return { token: null, blocked: true };

  channelSetup ??= Promise.all(categories.map(({ channel, label }) => Notifications.setNotificationChannelAsync(channel, {
    name: label, importance: Notifications.AndroidImportance.HIGH, sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  }))).catch((error) => {
    channelSetup = undefined;
    throw error;
  });
  await channelSetup;
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return { token: null, blocked: true };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pending = getNativeToken();
    const token = await Promise.race([pending, new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        if (tokenRequest === pending) tokenRequest = undefined;
        reject(new Error('Android push registration timed out.'));
      }, 10000);
    })]);
    return { token, blocked: false };
  } finally {
    clearTimeout(timer);
  }
}

export function createDeviceNotificationStore(api: ApiFetch, accountId: string) {
  async function request(body?: { preferences: NotificationPreferences } | { token: string | null }) {
    const path = `devices/${await getInstallationId()}`;
    const { data } = await withTimeout((signal) => api<DeviceResponse>(path, {
      signal,
      ...(body ? { method: 'PUT', body: JSON.stringify({ accountId, ...body }) } : {}),
    }));
    return data;
  }

  const key = `lahit.push.preferences.${encodeURIComponent(apiBaseUrl ?? 'local').replace(/%/g, '_')}.${accountId}`;
  const names = Object.keys(notificationCategories) as Array<keyof NotificationPreferences>;
  async function savedPreferences(): Promise<NotificationPreferences | undefined> {
    try {
      const raw = await SecureStore.getItemAsync(key);
      const preferences = raw && JSON.parse(raw);
      if (preferences && names.every(name => typeof preferences[name] === 'boolean')) return preferences;
    } catch { /* The server still holds the confirmed settings. */ }
  }

  return createNotificationStore({
    read: async () => {
      const state = await request();
      const desired = await savedPreferences();
      if (desired && state.configured && names.some(name => desired[name] !== state.preferences[name])) {
        return request({ preferences: desired });
      }
      return state;
    },
    savePreferences: async preferences => {
      await SecureStore.setItemAsync(key, JSON.stringify(preferences));
      return request({ preferences });
    },
    saveRegistration: (token) => request({ token }),
    getRegistration,
  });
}
