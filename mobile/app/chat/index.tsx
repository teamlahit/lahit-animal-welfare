import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BottomNav from '../../components/BottomNav';
import BrandLockup from '../../components/BrandLockup';
import { colors } from '../../components/theme';
import { useSession } from '../../lib/session';

type ChatThread = { id: 'team' | 'staff'; title: string; description: string };

export default function ChatThreadsScreen() {
  const router = useRouter();
  const { apiFetch, status } = useSession();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadThreads = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ success: boolean; data: ChatThread[] }>('chat/threads');
      setThreads(response.data || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load team chats.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (status === 'signedIn') void loadThreads();
    if (status === 'signedOut') router.replace('/login');
  }, [loadThreads, router, status]);

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.topBar}><BrandLockup compact /></View>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadThreads(true)} tintColor={colors.forest} colors={[colors.forest]} />}
      >
        <Text style={styles.eyebrow}>LAHIT CONNECT</Text>
        <Text accessibilityRole="header" style={styles.title}>Team chat</Text>
        <Text style={styles.subtitle}>Coordinate with the people helping animals across LAHIT.</Text>
        {loading ? <ActivityIndicator style={styles.loader} size="large" color={colors.forest} /> : null}
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void loadThreads()} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : null}
        {!loading && !error ? threads.map((thread) => (
          <Pressable
            key={thread.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/chat/[threadId]', params: { threadId: thread.id } })}
            style={({ pressed }) => [styles.threadCard, pressed && styles.pressed]}
          >
            <View style={styles.threadIcon}><Text style={styles.threadIconText}>{thread.id === 'staff' ? 'S' : 'L'}</Text></View>
            <View style={styles.threadCopy}>
              <Text style={styles.threadTitle}>{thread.title}</Text>
              <Text style={styles.threadDescription}>{thread.description}</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        )) : null}
        <View style={styles.privacyNote}>
          <Text style={styles.privacyTitle}>Keep rescue contacts private</Text>
          <Text style={styles.privacyBody}>Use a case’s contact card to call its reporter. Chat blocks phone numbers and email addresses.</Text>
        </View>
      </ScrollView>
      <BottomNav active="chat" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 64, justifyContent: 'center', paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 20, paddingBottom: 28 },
  eyebrow: { marginTop: 8, color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 6, color: colors.ink, fontSize: 28, fontWeight: '900', letterSpacing: -0.8 },
  subtitle: { marginTop: 5, color: colors.body, fontSize: 13, lineHeight: 19 },
  loader: { marginTop: 36 },
  threadCard: { minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 13, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 19, backgroundColor: colors.surface },
  pressed: { opacity: 0.82 },
  threadIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.surfaceSoft },
  threadIconText: { color: colors.forest, fontSize: 18, fontWeight: '900' },
  threadCopy: { flex: 1, minWidth: 0 },
  threadTitle: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  threadDescription: { marginTop: 4, color: colors.muted, fontSize: 11, lineHeight: 16 },
  arrow: { color: colors.forest, fontSize: 22, fontWeight: '600' },
  privacyNote: { marginTop: 22, padding: 16, borderRadius: 17, backgroundColor: '#edf1ec' },
  privacyTitle: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  privacyBody: { marginTop: 5, color: colors.body, fontSize: 11, lineHeight: 16 },
  errorCard: { marginTop: 18, padding: 16, borderWidth: 1, borderColor: colors.redSoft, borderRadius: 17, backgroundColor: colors.surface },
  errorText: { color: colors.red, fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginTop: 10, paddingHorizontal: 15, borderRadius: 12, backgroundColor: colors.forest },
  retryText: { color: colors.white, fontSize: 11, fontWeight: '900' },
});
