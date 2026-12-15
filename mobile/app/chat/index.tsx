import { friendlyError } from '../../lib/friendly-error';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useChatUnread } from '../../components/ChatUnreadProvider';
import { WorkspaceBody } from '../../components/WorkspaceTabs';
import { workspace, useValley, useScreenStyles, type, type Palette } from '../../components/theme';
import { canKeepCachedRead } from '../../lib/api';
import { threadsFreshMs, threadsPath } from '../../lib/workspace-reads';
import { useSession } from '../../lib/session';

type ChatThread = { id: 'team' | 'staff'; title: string; description: string; latest?: { text: string; authorName: string; createdAt: string } | null };

function previewDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function ChatThreadsScreen() {
  const { colors } = useValley();
  const { counts, refresh: refreshUnread } = useChatUnread();
  const styles = useScreenStyles(makeStyles);
  const router = useRouter();
  const { apiFetch, readCache, status } = useSession();
  const [threads, setThreads] = useState<ChatThread[]>(() => readCache.peek<{ data: ChatThread[] }>(threadsPath)?.data || []);
  const [loading, setLoading] = useState(() => readCache.peek(threadsPath) === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const loadId = useRef(0);

  const loadThreads = useCallback(async (refresh = false) => {
    const id = ++loadId.current;
    const path = threadsPath;
    const cached = readCache.peek<{ data: ChatThread[] }>(path);
    if (refresh) setRefreshing(true);
    else setLoading(!cached);
    if (cached) setThreads(cached.data || []);
    setError('');
    try {
      const response = await readCache.load(path, refresh ? 0 : threadsFreshMs, () => apiFetch<{ data: ChatThread[] }>(path));
      if (id === loadId.current) setThreads(response.data || []);
    } catch (cause) {
      if (id === loadId.current && (!cached || !canKeepCachedRead(cause))) {
        setError(friendlyError(cause, 'Could not load team chats.'));
      }
    } finally {
      if (id === loadId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, readCache]);

  useFocusEffect(useCallback(() => {
    if (status === 'signedIn') { void loadThreads(); refreshUnread(); }
    if (status === 'signedOut') router.replace('/login');
    return () => { loadId.current += 1; };
  }, [loadThreads, refreshUnread, router, status]));

  return (
    <SafeAreaView edges={[]} style={styles.page}>
      <WorkspaceBody route="/chat">
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadThreads(true); refreshUnread(); }} tintColor={colors.forest} colors={[colors.forest]} />}
        >
          {loading ? <ActivityIndicator style={styles.loader} size="large" color={colors.forest} /> : null}
          {error ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={() => void loadThreads()} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable>
            </View>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => router.push('/chat/saved-profiles')} style={styles.savedProfiles}>
          <Text style={styles.threadTitle}>Saved profiles</Text>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
        {!loading && !error ? (
            threads.length ? (
              <View style={styles.threads}>
                {threads.map((thread, index) => (
                  <Pressable
                    key={thread.id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/chat/[threadId]', params: { threadId: thread.id } })}
                    style={({ pressed }) => [styles.threadRow, index > 0 && styles.threadDivider, pressed && styles.pressed]}
                  >
                    <View style={[styles.threadIcon, thread.id === 'staff' && styles.staffIcon]}>
                      <Text accessible={false} style={styles.threadIconText}>{thread.id === 'staff' ? 'S' : 'L'}</Text>
                    </View>
                    <View style={styles.threadCopy}>
                      <View style={styles.threadHeading}>
                        <Text style={styles.threadTitle}>{thread.title}</Text>
                        {thread.latest ? <Text style={styles.threadTime}>{previewDate(thread.latest.createdAt)}</Text> : null}
                      </View>
                      <Text numberOfLines={2} style={styles.threadDescription}>
                        {thread.latest ? <><Text style={styles.author}>{thread.latest.authorName}</Text>{`: ${thread.latest.text}`}</> : thread.description}
                      </Text>
                    </View>
                    {counts[thread.id] > 0 && <View style={styles.unread}>
                    <Text accessibilityLabel={`${counts[thread.id]} unread messages`} style={styles.unreadText}>{counts[thread.id]}</Text>
                  </View>}
                  <Text accessible={false} style={styles.arrow}>›</Text>
                  </Pressable>
                ))}
              </View>
            ) : <Text style={styles.empty}>No team chats are available yet.</Text>
          ) : null}
          {!error && !loading && threads.length ? (
            <Text style={styles.privacyNote}>Keep phone numbers and emails out of chat. Use the contact details on each case.</Text>
          ) : null}
        </ScrollView>
      </WorkspaceBody>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: workspace.gutter, paddingTop: workspace.topSpacing, paddingBottom: 28 },
  unread: { borderRadius: 12, minWidth: 25, minHeight: 24, paddingHorizontal: 5, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.button },
  unreadText: { color: colors.white, fontFamily: type.bold, fontSize: 12 },
  savedProfiles: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, marginBottom: 12, minHeight: 48, backgroundColor: colors.surfaceSoft, borderRadius: 16 },
  loader: { marginTop: 36 },
  threads: { borderWidth: 1, borderColor: colors.border, borderRadius: workspace.cardRadius, backgroundColor: colors.surface, overflow: 'hidden' },
  threadRow: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  threadDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceSoft },
  threadIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.surfaceSoft },
  staffIcon: { backgroundColor: colors.blueSoft },
  threadIconText: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  threadCopy: { flex: 1, minWidth: 0 },
  threadHeading: { fontFamily: type.display, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 2 },
  threadTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  threadTime: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  threadDescription: { marginTop: 4, color: colors.body, fontSize: 13, lineHeight: 18 },
  author: { color: colors.ink, fontWeight: '700' },
  arrow: { color: colors.forest, fontSize: 22, fontWeight: '600' },
  privacyNote: { marginTop: 14, paddingHorizontal: 3, color: colors.body, fontSize: 12, lineHeight: 18 },
  empty: { color: colors.body, fontSize: 14, lineHeight: 20, paddingVertical: 18 },
  errorCard: { marginTop: 18, padding: 16, borderWidth: 1, borderColor: colors.redSoft, borderRadius: 17, backgroundColor: colors.surface },
  errorText: { color: colors.red, fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginTop: 10, paddingHorizontal: 15, borderRadius: 12, backgroundColor: colors.button },
  retryText: { color: colors.white, fontSize: 11, fontWeight: '900' },
});
