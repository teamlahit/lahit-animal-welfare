import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const notificationCategories = {
  newRescue: { label: 'New rescue reports', detail: 'New cases your team can review.', channel: 'rescue-reports' },
  caseUpdate: { label: 'Case updates', detail: 'Updates on cases you can access and are involved in.', channel: 'case-updates' },
  chat: { label: 'Chat messages', detail: 'New messages in your team or staff chats.', channel: 'team-messages' },
} as const;

export type NotificationCategory = keyof typeof notificationCategories;
export type NotificationPreferences = Record<NotificationCategory, boolean>;
export type NotificationState = {
  configured: boolean;
  registered: boolean;
  preferences: NotificationPreferences;
};
type ApiFetch = <T>(path: string, init?: RequestInit) => Promise<T>;
type DeviceResponse = { data: NotificationState };

const installationKey = 'lahit.mobile.push.installation';
const categories = Object.values(notificationCategories);
let installationId: Promise<string> | undefined;
let pendingChange: Promise<unknown> = Promise.resolve();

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

export async function readNotificationState(api: ApiFetch) {
  const result = await api<DeviceResponse>(`devices/${await getInstallationId()}`);
  return result.data;
}

async function register(api: ApiFetch, accountId: string, preferences: NotificationPreferences, token: string | null) {
  const result = await api<DeviceResponse>(`devices/${await getInstallationId()}`, {
    method: 'PUT',
    body: JSON.stringify({ accountId, token, preferences }),
  });
  return result.data;
}

function serialChange<T>(work: () => Promise<T>): Promise<T> {
  const next = pendingChange.then(work, work);
  pendingChange = next.catch(() => {});
  return next;
}

async function nativeToken(askPermission: boolean) {
  if (!firebaseInBuild) return null;
  await Promise.all(categories.map(({ channel, label }) => Notifications.setNotificationChannelAsync(channel, {
    name: label, importance: Notifications.AndroidImportance.HIGH, sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  })));
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && askPermission && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return null;
  const token = await Notifications.getDevicePushTokenAsync();
  if (token.type !== 'android' || typeof token.data !== 'string') throw new Error('Android did not return a notification token.');
  return token.data;
}

export function saveNotificationPreference(api: ApiFetch, accountId: string, category: NotificationCategory, enabled: boolean) {
  return serialChange(async () => {
    const state = await readNotificationState(api);
    const preferences = { ...state.preferences, [category]: enabled };
    let token: string | null = null;
    if (state.configured && Object.values(preferences).some(Boolean)) {
      token = enabled ? await nativeToken(true) : await nativeToken(false).catch(() => null);
    }
    return register(api, accountId, preferences, token);
  });
}

export function refreshNotificationRegistration(api: ApiFetch, accountId: string, rotatedToken?: string) {
  return serialChange(async () => {
    const state = await readNotificationState(api);
    if (!state.configured || !Object.values(state.preferences).some(Boolean)) return;
    const token = rotatedToken && (await Notifications.getPermissionsAsync()).granted
      ? rotatedToken
      : await nativeToken(false);
    if (token || state.registered) await register(api, accountId, state.preferences, token);
  });
}
