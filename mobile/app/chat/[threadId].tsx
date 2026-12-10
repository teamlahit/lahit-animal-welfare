import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient, type PubSubClient } from '@ably/pubsub-device';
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
import BottomNav from '../../components/BottomNav';
import { colors } from '../../components/theme';
import { useSession } from '../../lib/session';

type Message = { id: string; authorId: string; authorName: string; authorRole: string; text: string; createdAt: string };
type MessageResponse = { success: boolean; data: Message[] };
type ChatSubscription = { data: { channel: string; token: string } };

function createUuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export default function ChatThreadScreen() {
  const router = useRouter();
  const { threadId: rawThreadId } = useLocalSearchParams<{ threadId: string }>();
  const threadId = rawThreadId === 'staff' ? 'staff' : rawThreadId === 'team' ? 'team' : '';
  const title = threadId === 'staff' ? 'Staff coordination' : 'LAHIT team';
  const { apiFetch, status, user } = useSession();
  const listRef = useRef<FlatList<Message>>(null);
  const requestKey = useRef<{ text: string; key: string } | null>(null);
  const lastMessageLoad = useRef(0);
  const loadedThread = useRef('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const loadMessages = useCallback(async (quiet = false) => {
    if (!threadId) {
      setError('This chat link is invalid.');
      setLoading(false);
      return;
    }
    const loadId = ++lastMessageLoad.current;
    if (!quiet) setLoading(true);
    try {
      const response = await apiFetch<MessageResponse>(`chat/threads/${threadId}/messages?limit=100`);
      if (loadId !== lastMessageLoad.current) return;
      loadedThread.current = threadId;
      setMessages(response.data || []);
      setError('');
    } catch (cause) {
      if (loadId !== lastMessageLoad.current) return;
      if (!quiet || loadedThread.current !== threadId) setError(cause instanceof Error ? cause.message : 'Could not load messages.');
    } finally {
      if (loadId === lastMessageLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, threadId]);

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
  }, [router, status]);

  useFocusEffect(useCallback(() => {
    if (status !== 'signedIn') return undefined;
    if (loadedThread.current !== threadId) setMessages([]);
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
        await channel.subscribe('message-added', refresh);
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
    if (requestKey.current?.text !== text) requestKey.current = { text, key: createUuid() };
    try {
      await apiFetch(`chat/threads/${threadId}/messages`, {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKey.current.key },
        body: JSON.stringify({ text }),
      });
      setDraft('');
      requestKey.current = null;
      await loadMessages(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Message could not be sent. Your draft is still here.');
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to chats" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backArrow}>‹</Text></Pressable>
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Text style={styles.headerHint}>Messages refresh automatically</Text>
          </View>
          <View style={styles.headerMark}><Text style={styles.headerMarkText}>{threadId === 'staff' ? 'S' : 'L'}</Text></View>
        </View>

        <View style={styles.safetyNote}><Text style={styles.safetyText}>Please don’t post reporter phone numbers or email addresses here. Use the open case contact card to reach them.</Text></View>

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
            data={messages}
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadMessages(true); }} tintColor={colors.forest} colors={[colors.forest]} />}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>Start the conversation</Text><Text style={styles.bodyText}>Share a useful update or ask the LAHIT team a question.</Text></View>}
            renderItem={({ item }) => {
              const own = item.authorId === user?.id;
              return (
                <View style={[styles.messageRow, own && styles.messageRowOwn]}>
                  <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                    {!own ? <Text style={styles.author}>{item.authorName} <Text style={styles.role}>{item.authorRole === 'volunteer' ? 'VOLUNTEER' : item.authorRole.toUpperCase()}</Text></Text> : null}
                    <Text style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text>
                    <Text style={[styles.messageTime, own && styles.messageTimeOwn]}>{timeLabel(item.createdAt)}</Text>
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
            value={draft}
            onChangeText={(value) => { setDraft(value); if (requestKey.current?.text !== value.trim()) requestKey.current = null; }}
            placeholder="Write a message…"
            placeholderTextColor={colors.muted}
            multiline
            maxLength={2000}
            style={styles.input}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim() || sending} onPress={() => void sendMessage()} style={[styles.sendButton, (!draft.trim() || sending) && styles.sendDisabled]}>
            <Text style={styles.sendText}>{sending ? '…' : '↑'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <BottomNav active="chat" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  backButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.surfaceSoft },
  backArrow: { marginTop: -4, color: colors.forest, fontSize: 30, lineHeight: 34 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  headerHint: { marginTop: 2, color: colors.muted, fontSize: 10 },
  headerMark: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#e9eee7' },
  headerMarkText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  safetyNote: { marginHorizontal: 14, marginTop: 10, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: '#edf1ec' },
  safetyText: { color: colors.body, fontSize: 10, lineHeight: 15 },
  messageList: { flex: 1 },
  messageContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 14, paddingBottom: 24 },
  messageContentEmpty: { flexGrow: 1, justifyContent: 'center' },
  messageRow: { flexDirection: 'row', justifyContent: 'flex-start', marginTop: 9 },
  messageRowOwn: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '86%', minWidth: 100, paddingHorizontal: 13, paddingTop: 10, paddingBottom: 7, borderRadius: 17 },
  bubbleOther: { borderBottomLeftRadius: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bubbleOwn: { borderBottomRightRadius: 5, backgroundColor: colors.forest },
  author: { marginBottom: 5, color: colors.forest, fontSize: 10, fontWeight: '900' },
  role: { color: colors.muted, fontSize: 8, letterSpacing: 0.4 },
  messageText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  messageTextOwn: { color: colors.white },
  messageTime: { alignSelf: 'flex-end', marginTop: 4, color: colors.muted, fontSize: 9 },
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
  sendButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.forest },
  sendDisabled: { opacity: 0.4 },
  sendText: { marginTop: -2, color: colors.white, fontSize: 22, fontWeight: '800' },
});
