import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { firebaseInBuild } from '../lib/notifications';
import { useNotificationStore } from './NotificationSettingsProvider';
import { useChatUnread } from './ChatUnreadProvider';
import { useSession } from '../lib/session';

export default function MobileNotifications() {
  const { status, user, readCache } = useSession();
  const store = useNotificationStore();
  const { refresh: refreshUnread } = useChatUnread();
  const router = useRouter();
  const path = usePathname();
  const currentPath = useRef(path);
  currentPath.current = path;
  const navigationKey = useRootNavigationState()?.key;
  const accountId = user?.id;
  const openedNotification = useRef<string | null>(null);

  useEffect(() => {
    if (!firebaseInBuild || status !== 'signedIn' || !accountId || !navigationKey) return;
    let active = true;
    const allowed = (data: Notifications.NotificationContent['data']) => {
      if (data?.accountId !== accountId || data?.actorId === accountId) return false;
      const state = store?.getSnapshot().state;
      const kind = data.kind;
      if (kind !== 'chat' && kind !== 'newRescue' && kind !== 'caseUpdate') return false;
      return !!state?.preferences[kind];
    };
    Notifications.setNotificationHandler({
      handleNotification: async ({ request }) => {
        const data = request.content.data;
        const inThread = data?.kind === 'chat' && currentPath.current === '/chat/' + data.threadId;
        const show = active && allowed(data) && !inThread;
        return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
      },
    });
    const refresh = (token?: string) => {
      if (active) store?.refreshRegistration(token);
    };
    const invalidate = (data: Notifications.NotificationContent['data']) => {
      if (data?.accountId !== accountId || data.actorId === accountId) return;
      if (data.kind === 'chat') {
        readCache.invalidate('chat/threads');
        if (data.threadId === 'team' || data.threadId === 'staff') refreshUnread(data.threadId);
      }
      if (data.kind === 'newRescue' || data.kind === 'caseUpdate') readCache.invalidate('reports');
    };
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!active || !response) return;
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      const { identifier, content: { data } } = response.notification.request;
      if (data?.accountId !== accountId || data.actorId === accountId) return;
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
      Notifications.setNotificationHandler(null);
      foreground.remove();
      rotation.remove();
      responses.remove();
      received.remove();
    };
  }, [accountId, navigationKey, readCache, refreshUnread, router, status, store]);

  return null;
}
