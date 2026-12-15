import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useSession } from '../lib/session';
import { apiBaseUrl } from '../lib/api';
import { messagesPathFor } from '../lib/workspace-reads';
import { isAfter, messageMarker, unreadCount, type ChatId, type ChatMarker, type UnreadMessage } from '../lib/chat-unread';

type Markers = Partial<Record<ChatId, ChatMarker>>;
type Feeds = Partial<Record<ChatId, UnreadMessage[]>>;
type State = { counts: Record<ChatId, number>; refresh: (thread?: ChatId) => void; markRead: (thread: ChatId, messages: UnreadMessage[]) => void };
const Context = createContext<State>({ counts: { team: 0, staff: 0 }, refresh: () => {}, markRead: () => {} });
const cacheKey = (id: string) => 'lahit-chat-read-' + encodeURIComponent(apiBaseUrl || 'local') + '-' + encodeURIComponent(id);

async function readMarkers(key: string): Promise<Markers> {
  try {
    const raw = Platform.OS === 'web' ? localStorage.getItem(key) : await FileSystem.readAsStringAsync(FileSystem.documentDirectory + key);
    const value = raw ? JSON.parse(raw) : {};
    const result: Markers = {};
    for (const thread of ['team', 'staff'] as const) {
      if (typeof value?.[thread]?.id === 'string' && Number.isFinite(value[thread].time)) result[thread] = value[thread];
    }
    return result;
  } catch { return {}; }
}

function AccountUnread({ children, id, staff }: PropsWithChildren<{ id: string; staff: boolean }>) {
  const { apiFetch, readCache } = useSession();
  const [feedState, setFeedState] = useState<{ id: string; feeds: Feeds }>({ id, feeds: {} });
  const feeds = useMemo(() => feedState.id === id ? feedState.feeds : {}, [feedState, id]);
  const account = useRef(id);
  account.current = id;
  const [markers, setMarkers] = useState<Markers>({});
  const read = useRef<Markers>({});
  const writes = useRef(Promise.resolve());
  const active = useRef(true);
  const loaded = useRef(false);
  const key = cacheKey(id);

  const persist = useCallback(() => {
    if (!loaded.current) return;
    const raw = JSON.stringify(read.current);
    writes.current = writes.current.catch(() => {}).then(async () => {
      if (Platform.OS === 'web') localStorage.setItem(key, raw);
      else await FileSystem.writeAsStringAsync(FileSystem.documentDirectory + key, raw);
    }).catch(() => {});
  }, [key]);

  useEffect(() => {
    active.current = true;
    loaded.current = false;
    read.current = {};
    setMarkers({});
    setFeedState({ id, feeds: {} });
    if (!id) return () => { active.current = false; };
    let cancelled = false;
    void readMarkers(key).then(saved => {
      if (cancelled || !active.current) return;
      const merged = { ...read.current };
      for (const thread of ['team', 'staff'] as const) {
        const marker = saved[thread];
        if (marker && isAfter(marker, merged[thread])) merged[thread] = marker;
      }
      const changedWhileLoading = Object.keys(read.current).length > 0;
      read.current = merged;
      loaded.current = true;
      setMarkers(merged);
      if (changedWhileLoading) persist();
    });
    return () => { cancelled = true; active.current = false; };
  }, [key, persist, id]);

  const refresh = useCallback((thread?: ChatId) => {
    if (!id || AppState.currentState === 'background') return;
    const allowed: ChatId[] = staff ? ['team', 'staff'] : ['team'];
    for (const chat of allowed) {
      if (thread && chat !== thread) continue;
      const path = messagesPathFor(chat);
      void readCache.load(path, thread ? 0 : 20_000, () => apiFetch<{ data: UnreadMessage[] }>(path)).then(result => {
        if (active.current && account.current === id && Array.isArray(result.data)) {
          setFeedState(current => ({ id, feeds: { ...(current.id === id ? current.feeds : {}), [chat]: result.data } }));
        }
      }).catch(() => {});
    }
  }, [apiFetch, id, readCache, staff]);

  useEffect(() => {
    if (!id) return;
    refresh();
    const timer = setInterval(() => refresh(), 25_000);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); foreground.remove(); };
  }, [refresh, id]);

  const markRead = useCallback((thread: ChatId, messages: UnreadMessage[]) => {
    if (!id || AppState.currentState === 'background') return;
    let latest = read.current[thread];
    for (const message of messages) {
      if (message.authorId === id) continue;
      const marker = messageMarker(message);
      if (isAfter(marker, latest)) latest = marker;
    }
    if (!latest || latest === read.current[thread]) return;
    read.current = { ...read.current, [thread]: latest };
    setMarkers(read.current);
    persist();
  }, [id, persist]);

  const value = useMemo(() => ({
    counts: { team: unreadCount(feeds.team ?? [], id, markers.team), staff: staff ? unreadCount(feeds.staff ?? [], id, markers.staff) : 0 },
    refresh, markRead,
  }), [feeds, id, markers, staff, refresh, markRead]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export default function ChatUnreadProvider({ children }: PropsWithChildren) {
  const { status, user } = useSession();
  const id = status === 'signedIn' ? user?.id ?? '' : '';
  return <AccountUnread id={id} staff={!!id && (user?.role === 'admin' || user?.role === 'editor')}>{children}</AccountUnread>;
}
export const useChatUnread = () => useContext(Context);
