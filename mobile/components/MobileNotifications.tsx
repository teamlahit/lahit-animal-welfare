import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { firebaseInBuild } from '../lib/notifications';
import { useNotificationStore } from './NotificationSettingsProvider';
import { useSession } from '../lib/session';

if (firebaseInBuild) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

export default function MobileNotifications() {
  const { status, user, readCache } = useSession();
  const store = useNotificationStore();
  const router = useRouter();
  const navigationKey = useRootNavigationState()?.key;
  const accountId = user?.id;
  const openedNotification = useRef<string | null>(null);

  useEffect(() => {
    if (!firebaseInBuild || status !== 'signedIn' || !accountId || !navigationKey) return;
    let active = true;
    const refresh = (token?: string) => {
      if (active) store?.refreshRegistration(token);
    };
    const invalidate = (data: Notifications.NotificationContent['data']) => {
      if (data?.accountId !== accountId) return;
      if (data.kind === 'chat') readCache.invalidate('chat/threads');
      if (data.kind === 'newRescue' || data.kind === 'caseUpdate') readCache.invalidate('reports');
    };
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!active || !response) return;
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      const { identifier, content: { data } } = response.notification.request;
      if (data?.accountId !== accountId) return;
      if (openedNotification.current === identifier) return;
      openedNotification.current = identifier;
      invalidate(data);
      if (data.kind === 'chat' && (data.threadId === 'staff' || data.threadId === 'team')) {
        router.push({ pathname: '/chat/[threadId]', params: { threadId: data.threadId, latest: identifier } });
      } else if ((data.kind === 'newRescue' || data.kind === 'caseUpdate') &&
        typeof data.reportId === 'string' && /^[a-f0-9]{24}$/i.test(data.reportId)) {
        router.push({ pathname: '/cases/[id]', params: { id: data.reportId } });
      }
    };

    const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    const rotation = Notifications.addPushTokenListener((token) => {
      if (token.type === 'android' && typeof token.data === 'string') refresh(token.data);
    });
    const responses = Notifications.addNotificationResponseReceivedListener(open);
    const received = Notifications.addNotificationReceivedListener(({ request }) => invalidate(request.content.data));
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    return () => {
      active = false;
      foreground.remove();
      rotation.remove();
      responses.remove();
      received.remove();
    };
  }, [accountId, navigationKey, readCache, router, status, store]);

  return null;
}
