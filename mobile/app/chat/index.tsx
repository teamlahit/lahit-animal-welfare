import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import BottomNav from '../../components/BottomNav';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { colors, workspace } from '../../components/theme';
import { canKeepCachedRead } from '../../lib/api';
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
  const router = useRouter();
  const { apiFetch, readCache, status } = useSession();
  const [threads, setThreads] = useState<ChatThread[]>(() => readCache.peek<{ data: ChatThread[] }>('chat/threads')?.data || []);
  const [loading, setLoading] = useState(() => readCache.peek('chat/threads') === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const loadId = useRef(0);

  const loadThreads = useCallback(async (refresh = false) => {
    const id = ++loadId.current;
    const path = 'chat/threads';
    const cached = readCache.peek<{ data: ChatThread[] }>(path);
    if (refresh) setRefreshing(true);
    else setLoading(!cached);
    if (cached) setThreads(cached.data || []);
    setError('');
    try {
      const response = await readCache.load(path, refresh ? 0 : 10000, () => apiFetch<{ data: ChatThread[] }>(path));
      if (id === loadId.current) setThreads(response.data || []);
    } catch (cause) {
      if (id === loadId.current && (!cached || !canKeepCachedRead(cause))) {
        setError(cause instanceof Error ? cause.message : 'Could not load team chats.');
      }
    } finally {
      if (id === loadId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, readCache]);

  useFocusEffect(useCallback(() => {
    if (status === 'signedIn') void loadThreads();
    if (status === 'signedOut') router.replace('/login');
    return () => { loadId.current += 1; };
  }, [loadThreads, router, status]));

  return (
    <SafeAreaView style={styles.page}>
      <WorkspaceHeader title="Chats" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadThreads(true)} tintColor={colors.forest} colors={[colors.forest]} />}
      >
        {loading ? <ActivityIndicator style={styles.loader} size="large" color={colors.forest} /> : null}
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void loadThreads()} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : null}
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
      <BottomNav active="chat" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: workspace.gutter, paddingTop: workspace.topSpacing, paddingBottom: 28 },
  loader: { marginTop: 36 },
  threads: { borderWidth: 1, borderColor: colors.border, borderRadius: workspace.cardRadius, backgroundColor: colors.surface, overflow: 'hidden' },
  threadRow: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  threadDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceSoft },
  threadIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.surfaceSoft },
  staffIcon: { backgroundColor: colors.blueSoft },
  threadIconText: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  threadCopy: { flex: 1, minWidth: 0 },
  threadHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 2 },
  threadTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  threadTime: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  threadDescription: { marginTop: 4, color: colors.body, fontSize: 13, lineHeight: 18 },
  author: { color: colors.ink, fontWeight: '700' },
  arrow: { color: colors.forest, fontSize: 22, fontWeight: '600' },
  privacyNote: { marginTop: 14, paddingHorizontal: 3, color: colors.body, fontSize: 12, lineHeight: 18 },
  empty: { color: colors.body, fontSize: 14, lineHeight: 20, paddingVertical: 18 },
  errorCard: { marginTop: 18, padding: 16, borderWidth: 1, borderColor: colors.redSoft, borderRadius: 17, backgroundColor: colors.surface },
  errorText: { color: colors.red, fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginTop: 10, paddingHorizontal: 15, borderRadius: 12, backgroundColor: colors.forest },
  retryText: { color: colors.white, fontSize: 11, fontWeight: '900' },
});
