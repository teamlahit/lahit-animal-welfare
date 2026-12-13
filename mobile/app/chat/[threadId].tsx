import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type PubSubClient } from '@ably/pubsub-device';
import { randomUUID } from 'expo-crypto';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import MemberAvatar from '../../components/MemberAvatar';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { colors } from '../../components/theme';
import { canKeepCachedRead } from '../../lib/api';
import { useSession } from '../../lib/session';

type Message = { id: string; authorId: string; authorName: string; authorRole: string; authorAvatarUrl?: string | null; text: string; createdAt: string };
type MessageResponse = { success: boolean; data: Message[] };
type ChatSubscription = { data: { channel: string; token: string } };

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export default function ChatThreadScreen() {
  const router = useRouter();
  const { threadId: rawThreadId, latest } = useLocalSearchParams<{ threadId: string; latest?: string }>();
  const threadId = rawThreadId === 'staff' ? 'staff' : rawThreadId === 'team' ? 'team' : '';
  const title = threadId === 'staff' ? 'Staff coordination' : 'LAHIT team';
  const { apiFetch, readCache, status, user } = useSession();
  const listRef = useRef<FlatList<Message>>(null);
  const followLatest = useRef(true);
  const requestKey = useRef<{ text: string; key: string } | null>(null);
  const lastMessageLoad = useRef(0);
  const loadedThread = useRef('');
  const [messages, setMessages] = useState<Message[]>([]);
  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const messagesPath = `chat/threads/${threadId}/messages?limit=100`;
  const loadMessages = useCallback(async (quiet = false, force = false) => {
    if (!threadId) {
      setError('This chat link is invalid.');
      setLoading(false);
      return;
    }
    const loadId = ++lastMessageLoad.current;
    const cached = readCache.peek<MessageResponse>(messagesPath);
    if (!quiet) {
      setLoading(!cached);
      if (cached) {
        loadedThread.current = threadId;
        setMessages(cached.data || []);
        setError('');
      }
    }
    try {
      const response = await readCache.load(messagesPath, force ? 0 : 5000, () => apiFetch<MessageResponse>(messagesPath));
      if (loadId !== lastMessageLoad.current) return;
      loadedThread.current = threadId;
      setMessages(response.data || []);
      setError('');
    } catch (cause) {
      if (loadId !== lastMessageLoad.current) return;
      if (!canKeepCachedRead(cause)) {
        loadedThread.current = '';
        setMessages([]);
        setError(cause instanceof Error ? cause.message : 'Could not load messages.');
      } else if (!cached && loadedThread.current !== threadId) {
        setError(cause instanceof Error ? cause.message : 'Could not load messages.');
      }
    } finally {
      if (loadId === lastMessageLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, messagesPath, readCache, threadId]);

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
  }, [router, status]);

  useEffect(() => {
    if (!latest) return;
    followLatest.current = true;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [latest, threadId]);

  useFocusEffect(useCallback(() => {
    if (status !== 'signedIn') return undefined;
    if (loadedThread.current !== threadId) {
      followLatest.current = true;
      setMessages([]);
    }
    void loadMessages();
    if (!threadId) return undefined;

    let active = true;
    let client: PubSubClient | undefined;
    let subscriptionChannel: string | undefined;
    let lastRefresh = Date.now();
    const refresh = () => {
      if (!active) return;
      lastRefresh = Date.now();
      void loadMessages(true);
    };
    const timer = setInterval(() => {
      const attached = client?.connection.state === 'connected' && subscriptionChannel &&
        client.channels.get(subscriptionChannel).state === 'attached';
      if (!attached || Date.now() - lastRefresh >= 30000) refresh();
    }, 8000);

    const requestSubscription = () => apiFetch<ChatSubscription>(`chat/threads/${threadId}/subscription`);
    void (async () => {
      try {
        const { data } = await requestSubscription();
        if (!active) return;
        subscriptionChannel = data.channel;
        let initialToken = data.token;
        client = createClient({
          authCallback: (_params, callback) => {
            if (initialToken) {
              callback(null, initialToken);
              initialToken = '';
              return;
            }
            void requestSubscription().then(
              ({ data: renewed }) => callback(null, renewed.token),
              () => callback('Live chat authorization failed', null),
            );
          },
        });
        const channel = client.channels.get(data.channel);
        channel.on('attached', refresh);
        await channel.subscribe('message-added', () => {
          if (!active) return;
          readCache.invalidate('chat/threads');
          lastRefresh = Date.now();
          void loadMessages(true, true);
        });
      } catch {
        client?.close();
      }
    })();

    return () => {
      active = false;
      lastMessageLoad.current += 1;
      clearInterval(timer);
      client?.close();
    };
  }, [apiFetch, loadMessages, status, threadId]));

  async function sendMessage() {
    const text = draft.trim();
    if (!text || sending || !threadId) return;
    setSending(true);
    setError('');
    if (requestKey.current?.text !== text) requestKey.current = { text, key: randomUUID() };
    try {
      const result = await apiFetch<{ data: Message }>(`chat/threads/${threadId}/messages`, {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKey.current.key },
        body: JSON.stringify({ text }),
      });
      followLatest.current = true;
      if (result.data) setMessages((current) => current.some((message) => message.id === result.data.id) ? current : [...current, result.data]);
      setDraft('');
      requestKey.current = null;
      await loadMessages(true, true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Message could not be sent. Your draft is still here.');
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <WorkspaceHeader title={title} backLabel="Back to chats" onBack={() => router.canGoBack() ? router.back() : router.replace('/chat')} />

        {loading ? (
          <View style={styles.loadingState}><ActivityIndicator size="large" color={colors.forest} /><Text style={styles.bodyText}>Loading messages…</Text></View>
        ) : error && !messages.length ? (
          <View style={styles.errorState}>
            <Text style={styles.errorTitle}>Chat unavailable</Text><Text style={styles.errorBody}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void loadMessages()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.messageList}
            contentContainerStyle={[styles.messageContent, !messages.length && styles.messageContentEmpty]}
            data={newestFirst}
            inverted
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadMessages(true, true); }} tintColor={colors.forest} colors={[colors.forest]} />}
            onScroll={({ nativeEvent }) => {
              followLatest.current = nativeEvent.contentOffset.y < 100;
            }}
            scrollEventThrottle={48}
            onContentSizeChange={() => { if (followLatest.current) listRef.current?.scrollToOffset({ offset: 0, animated: false }); }}
            ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>Start the conversation</Text><Text style={styles.bodyText}>Share a useful update or ask the LAHIT team a question.</Text></View>}
            renderItem={({ item, index }) => {
              const own = item.authorId === user?.id;
              const previous = newestFirst[index + 1];
              const day = new Date(item.createdAt);
              const previousDay = previous ? new Date(previous.createdAt) : null;
              const startsDay = !Number.isNaN(day.getTime()) && day.toDateString() !== previousDay?.toDateString();
              const startsGroup = startsDay || previous?.authorId !== item.authorId ||
                (previousDay && day.getTime() - previousDay.getTime() > 5 * 60_000);
              const role = item.authorRole === 'editor' ? 'Co-admin' : item.authorRole === 'admin' ? 'Admin' : 'Volunteer';
              return (
                <View>
                  {startsDay ? <Text style={styles.day}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(day)}</Text> : null}
                  <View accessibilityLabel={`${own ? 'You' : item.authorName}, ${item.text}, ${timeLabel(item.createdAt)}`} accessible style={[styles.messageRow, startsGroup && styles.groupStart, own && styles.messageRowOwn]}>
                    {!own ? <View style={styles.avatarSpace}>{startsGroup ? <MemberAvatar name={item.authorName} uri={item.authorAvatarUrl} size={32} /> : null}</View> : null}
                    <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                      {startsGroup ? <View style={styles.identity}>
                        <Text style={[styles.author, own && styles.authorOwn]}>{own ? 'You' : item.authorName}</Text>
                        {!own ? <Text style={styles.role}>{role}</Text> : null}
                      </View> : null}
                      <Text style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text>
                      <Text style={[styles.messageTime, own && styles.messageTimeOwn]}>{timeLabel(item.createdAt)}</Text>
                    </View>
                  </View>
                </View>
              );
            }}
          />
        )}

        {error && messages.length ? <Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text> : null}
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Message"
            editable={!sending && status === 'signedIn' && !!threadId && !(error && !messages.length)}
            value={draft}
            onChangeText={(value) => { setDraft(value); if (requestKey.current?.text !== value.trim()) requestKey.current = null; }}
            placeholder="Write a message…"
            placeholderTextColor={colors.muted}
            multiline
            maxLength={2000}
            style={styles.input}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim() || sending} onPress={() => void sendMessage()} style={[styles.sendButton, (!draft.trim() || sending) && styles.sendDisabled]}>
            <Text style={styles.sendText}>{sending ? '…' : 'Send'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  messageList: { flex: 1 },
  messageContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 14, paddingBottom: 24 },
  messageContentEmpty: { flexGrow: 1, justifyContent: 'center' },
  day: { alignSelf: 'center', color: colors.body, backgroundColor: colors.surfaceSoft, borderRadius: 99, fontSize: 12, fontWeight: '700', marginVertical: 10, paddingVertical: 4, paddingHorizontal: 10 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, justifyContent: 'flex-start', marginTop: 4 },
  groupStart: { marginTop: 12 },
  avatarSpace: { width: 32 },
  messageRowOwn: { justifyContent: 'flex-end' },
  bubble: { flexShrink: 1, maxWidth: '82%', minWidth: 84, paddingHorizontal: 13, paddingTop: 10, paddingBottom: 7, borderRadius: 17 },
  bubbleOther: { borderBottomLeftRadius: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bubbleOwn: { borderBottomRightRadius: 5, backgroundColor: colors.forest },
  identity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 5 },
  author: { color: colors.forest, fontSize: 13, fontWeight: '900' },
  authorOwn: { color: '#d5ebdd' },
  role: { color: colors.body, backgroundColor: colors.surfaceSoft, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2, fontSize: 10, fontWeight: '700' },
  messageText: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  messageTextOwn: { color: colors.white },
  messageTime: { alignSelf: 'flex-end', marginTop: 4, color: colors.muted, fontSize: 11 },
  messageTimeOwn: { color: '#c6dace' },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bodyText: { color: colors.body, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  errorState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  errorBody: { marginTop: 6, color: colors.body, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  retry: { minHeight: 42, justifyContent: 'center', marginTop: 14, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.forest },
  retryText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  emptyCard: { alignItems: 'center', padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  emptyTitle: { marginBottom: 6, color: colors.ink, fontSize: 15, fontWeight: '900' },
  inlineError: { marginHorizontal: 14, marginBottom: 6, color: colors.red, fontSize: 10 },
  composer: { width: '100%', maxWidth: 760, minHeight: 66, flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'center', gap: 9, paddingHorizontal: 13, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  input: { flex: 1, maxHeight: 120, minHeight: 44, paddingHorizontal: 13, paddingTop: 11, paddingBottom: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.canvas, color: colors.ink, fontSize: 13, lineHeight: 18 },
  sendButton: { minWidth: 60, height: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.forest },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: colors.white, fontSize: 13, fontWeight: '800' },
});
