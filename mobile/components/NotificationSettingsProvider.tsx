import { createContext, type PropsWithChildren, useContext, useEffect, useMemo } from 'react';
import { createDeviceNotificationStore, firebaseInBuild } from '../lib/notifications';
import type { NotificationStore } from '../lib/notification-store';
import { useSession } from '../lib/session';

const NotificationContext = createContext<NotificationStore | null>(null);

export default function NotificationSettingsProvider({ children }: PropsWithChildren) {
  const { status, user, apiFetch } = useSession();
  const accountId = status === 'signedIn' ? user?.id : undefined;
  const store = useMemo(
    () => firebaseInBuild && accountId ? createDeviceNotificationStore(apiFetch, accountId) : null,
    [accountId, apiFetch],
  );

  useEffect(() => {
    store?.start();
    return () => store?.stop();
  }, [store]);

  return <NotificationContext.Provider value={store}>{children}</NotificationContext.Provider>;
}

export function useNotificationStore() {
  return useContext(NotificationContext);
}
