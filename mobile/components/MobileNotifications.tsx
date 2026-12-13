import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { firebaseInBuild, refreshNotificationRegistration } from '../lib/notifications';
import { useSession } from '../lib/session';

if (firebaseInBuild) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

export default function MobileNotifications() {
  const { status, user, apiFetch } = useSession();
  const router = useRouter();
  const navigationKey = useRootNavigationState()?.key;
  const accountId = user?.id;
  const openedNotification = useRef<string | null>(null);

  useEffect(() => {
    if (!firebaseInBuild || status !== 'signedIn' || !accountId || !navigationKey) return;
    let active = true;
    const refresh = (token?: string) => {
      if (active) void refreshNotificationRegistration(apiFetch, accountId, token).catch(() => {});
    };
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!active || !response) return;
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      const { identifier, content: { data } } = response.notification.request;
      if (data?.accountId !== accountId) return;
      if (openedNotification.current === identifier) return;
      openedNotification.current = identifier;
      if (data.kind === 'chat' && (data.threadId === 'staff' || data.threadId === 'team')) {
        router.push({ pathname: '/chat/[threadId]', params: { threadId: data.threadId } });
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
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    refresh();
    return () => {
      active = false;
      foreground.remove();
      rotation.remove();
      responses.remove();
    };
  }, [accountId, apiFetch, navigationKey, router, status]);

  return null;
}
