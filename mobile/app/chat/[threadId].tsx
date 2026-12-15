import { friendlyError } from '../../lib/friendly-error';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient, type PubSubClient } from '@ably/pubsub-device';
import { randomUUID } from 'expo-crypto';
import {
  AppState,
  Modal,
  Share,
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
import { useValley, useScreenStyles, type, type Palette } from '../../components/theme';
import { canKeepCachedRead } from '../../lib/api';
import { messagesPathFor } from '../../lib/workspace-reads';
import { readSavedProfiles, writeSavedProfiles, type SavedProfile } from '../../lib/saved-profiles';
import { useChatUnread } from '../../components/ChatUnreadProvider';
import { useSession } from '../../lib/session';

type Quote = { id: string; authorName: string; text: string };
type Message = SavedProfile & { id: string; text: string; createdAt: string; replyTo?: Quote };
type MessageResponse = { success: boolean; data: Message[]; capabilities?: { replies?: boolean } };
type ChatSubscription = { data: { channel: string; token: string } };

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export default function ChatThreadScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const router = useRouter();
  const { threadId: rawThreadId, latest } = useLocalSearchParams<{ threadId: string; latest?: string }>();
  const threadId = rawThreadId === 'staff' ? 'staff' : rawThreadId === 'team' ? 'team' : '';
  const title = threadId === 'staff' ? 'Staff coordination' : 'LAHIT team';
  const { apiFetch, readCache, status, user } = useSession();
  const { markRead } = useChatUnread();
  const isReading = useRef(false);
  const listRef = useRef<FlatList<Message>>(null);
  const followLatest = useRef(true);
  const requestKey = useRef<{ text: string; reply?: string; key: string } | null>(null);
  const lastMessageLoad = useRef(0);
  const loadedThread = useRef('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [canReply, setCanReply] = useState(false);
  const composer = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [quote, setQuote] = useState<Quote>();
  const [options, setOptions] = useState<Message>();
  const [profile, setProfile] = useState<SavedProfile>();
  const [savedProfiles, setSavedProfiles] = useState<SavedProfile[]>([]);
  const profileSaving = useRef(false);
  const account = useRef(user?.id);
  account.current = user?.id;
  const visible = query.trim() ? messages.filter(message =>
    message.text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) ||
    message.authorName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : messages;
  useFocusEffect(useCallback(() => {
    let active = true;
    if (user) void readSavedProfiles(user.id).then(items => { if (active) setSavedProfiles(items); });
    return () => { active = false; };
  }, [user?.id]));

  async function toggleProfile() {
    if (!user || !profile || profileSaving.current) return;
    profileSaving.current = true;
    const id = user.id;
    const found = savedProfiles.some(item => item.authorId === profile.authorId);
    const next = found ? savedProfiles.filter(item => item.authorId !== profile.authorId) : [profile, ...savedProfiles].slice(0, 200);
    try {
      await writeSavedProfiles(id, next);
      if (account.current === id) setSavedProfiles(next);
    } catch {
      if (account.current === id) setError('Could not save this profile on your device.');
    } finally { profileSaving.current = false; }
  }
  const [error, setError] = useState('');

  const messagesPath = messagesPathFor(threadId);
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
        if (isReading.current && followLatest.current) markRead(threadId, cached.data || []);
        setCanReply(cached.capabilities?.replies === true);
        setError('');
      }
    }
    try {
      const response = await readCache.load(messagesPath, force ? 0 : 5000, () => apiFetch<MessageResponse>(messagesPath));
      if (loadId !== lastMessageLoad.current) return;
      loadedThread.current = threadId;
      setMessages(response.data || []);
      if (isReading.current && followLatest.current) markRead(threadId, response.data || []);
      setCanReply(response.capabilities?.replies === true);
      setError('');
    } catch (cause) {
      if (loadId !== lastMessageLoad.current) return;
      if (!canKeepCachedRead(cause)) {
        loadedThread.current = '';
        setMessages([]);
        setError(friendlyError(cause, 'Could not load messages.'));
      } else if (!cached && loadedThread.current !== threadId) {
        setError(friendlyError(cause, 'Could not load messages.'));
      }
    } finally {
      if (loadId === lastMessageLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, markRead, messagesPath, readCache, threadId]);

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
  }, [router, status]);

  useEffect(() => {
    if (!latest) return;
    followLatest.current = true;
    listRef.current?.scrollToEnd({ animated: false });
  }, [latest, threadId]);

  useFocusEffect(useCallback(() => {
    if (status !== 'signedIn') return undefined;
    isReading.current = !!threadId;
    if (loadedThread.current !== threadId) {
      followLatest.current = true;
      setMessages([]);
      setCanReply(false);
      setQuote(undefined);
      setSearch(false);
      setQuery('');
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
      void loadMessages(true, true);
    };
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const attached = client?.connection.state === 'connected' && subscriptionChannel &&
        client.channels.get(subscriptionChannel).state === 'attached';
      if (!attached || Date.now() - lastRefresh >= 30000) refresh();
    }, 8000);

    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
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
      isReading.current = false;
      lastMessageLoad.current += 1;
      clearInterval(timer);
      foreground.remove();
      client?.close();
    };
  }, [apiFetch, loadMessages, status, threadId]));

  async function sendMessage() {
    const text = draft.trim();
    if (!text || sending || !threadId) return;
    setSending(true);
    setError('');
    if (requestKey.current?.text !== text || requestKey.current?.reply !== quote?.id) requestKey.current = { text, reply: quote?.id, key: randomUUID() };
    try {
      const result = await apiFetch<{ data: Message }>(`chat/threads/${threadId}/messages`, {
        method: 'POST',
        headers: { 'Idempotency-Key': requestKey.current.key },
        body: JSON.stringify({ text, ...(quote ? { replyToId: quote.id } : {}) }),
      });
      followLatest.current = true;
      if (result.data) setMessages((current) => current.some((message) => message.id === result.data.id) ? current : [...current, result.data]);
      setDraft('');
      setQuote(undefined);
      requestKey.current = null;
      await loadMessages(true, true);
    } catch (cause) {
      setError(friendlyError(cause, 'Message could not be sent. Your draft is still here.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <WorkspaceHeader title={title} backLabel="Back to chats" onBack={() => router.canGoBack() ? router.back() : router.replace('/chat')} />

        <View style={styles.threadTools}>
          {search && <TextInput accessibilityLabel="Search messages" autoFocus value={query} onChangeText={setQuery}
            placeholder="Search loaded messages" placeholderTextColor={colors.muted} style={styles.search} />}
          <Pressable accessibilityRole="button" accessibilityLabel={search ? 'Close search' : 'Search messages'} style={styles.iconButton}
            onPress={() => { setSearch(!search); setQuery(''); }}>
            <Ionicons name={search ? 'close-outline' : 'search-outline'} size={23} color={colors.ink} />
          </Pressable>
        </View>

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
            onLayout={() => { if (!query && followLatest.current) listRef.current?.scrollToEnd({ animated: false }); }}
            contentContainerStyle={[styles.messageContent, !messages.length && styles.messageContentEmpty]}
            data={visible}
            removeClippedSubviews={false}
            keyExtractor={(item) => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadMessages(true, true); }} tintColor={colors.forest} colors={[colors.forest]} />}
            onScroll={({ nativeEvent }) => {
              const { contentSize, contentOffset, layoutMeasurement } = nativeEvent;
              followLatest.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100;
              if (threadId && isReading.current && followLatest.current && !query.trim()) markRead(threadId, messages);
            }}
            scrollEventThrottle={48}
            onContentSizeChange={() => { if (!query && followLatest.current) listRef.current?.scrollToEnd({ animated: false }); }}
            ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>{query.trim() ? 'No matching messages' : 'Start the conversation'}</Text>{!query.trim() && <Text style={styles.bodyText}>Share an update or ask the team a question.</Text>}</View>}
            renderItem={({ item, index }) => {
              const own = item.authorId === user?.id;
              const previous = visible[index - 1];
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
                    {!own ? <View style={styles.avatarSpace}>{startsGroup ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.authorName} profile`} onPress={() => setProfile(item)}>
                      <MemberAvatar name={item.authorName} uri={item.authorAvatarUrl} size={32} />
                    </Pressable> : null}</View> : null}
                    <Pressable accessibilityRole="button" accessibilityHint="Long press for message actions" onLongPress={() => setOptions(item)} onPress={() => setOptions(item)} style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                      {startsGroup ? <View style={styles.identity}>
                        <Text style={[styles.author, own && styles.authorOwn]}>{own ? 'You' : item.authorName}</Text>
                        {!own ? <Text style={styles.role}>{role}</Text> : null}
                      </View> : null}
                      {item.replyTo && <View style={[styles.quoted, own && styles.quotedOwn]}>
                        <Text numberOfLines={1} style={[styles.author, own && styles.authorOwn]}>{item.replyTo.authorName}</Text>
                        <Text numberOfLines={2} style={[styles.messageText, own && styles.messageTextOwn]}>{item.replyTo.text}</Text>
                      </View>}
                      <Text selectable style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text>
                      <Text style={[styles.messageTime, own && styles.messageTimeOwn]}>{timeLabel(item.createdAt)}{own ? '  ✓' : ''}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        )}

        {error && messages.length ? <Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text> : null}
        {quote && <View style={styles.replyBar}>
          <View style={styles.replyText}>
            <Text style={styles.author}>Replying to {quote.authorName}</Text>
            <Text numberOfLines={1} style={styles.messageText}>{quote.text}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setQuote(undefined)} style={styles.iconButton}>
            <Ionicons name="close" size={20} color={colors.ink} />
          </Pressable>
        </View>}
        <View style={styles.composer}>
          <TextInput
            ref={composer}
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
            <Ionicons name={sending ? 'ellipsis-horizontal' : 'send'} color={colors.white} size={21} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={!!(options || profile)} transparent onRequestClose={() => { setOptions(undefined); setProfile(undefined); }}>
        <View style={styles.scrim}>
          <View style={styles.sheet}>
            {options && <>
              <Text numberOfLines={2} style={styles.messageText}>{options.text}</Text>
              {canReply && <Pressable accessibilityRole="button" style={styles.sheetAction} onPress={() => { setQuote(options); setOptions(undefined); setTimeout(() => composer.current?.focus(), 180); }}><Text style={styles.author}>Reply</Text></Pressable>}
              <Pressable accessibilityRole="button" style={styles.sheetAction} onPress={() => { void Share.share({ message: options.text }).catch(() => {}); setOptions(undefined); }}><Text style={styles.author}>Share message</Text></Pressable>
              {options.authorId !== user?.id && <Pressable accessibilityRole="button" style={styles.sheetAction} onPress={() => { setProfile(options); setOptions(undefined); }}><Text style={styles.author}>View profile</Text></Pressable>}
            </>}
            {profile && <>
              <MemberAvatar name={profile.authorName} uri={profile.authorAvatarUrl} size={70} />
              <Text style={styles.profileName}>{profile.authorName}</Text>
              <Text style={styles.messageText}>{profile.authorRole === 'editor' ? 'Staff' : profile.authorRole === 'admin' ? 'Admin' : 'Volunteer'}</Text>
              <Pressable accessibilityRole="button" style={styles.sheetAction} onPress={() => void toggleProfile()}><Text style={styles.author}>{savedProfiles.some(item => item.authorId === profile.authorId) ? 'Remove from saved profiles' : 'Save profile'}</Text></Pressable>
            </>}
            <Pressable accessibilityRole="button" style={styles.sheetAction} onPress={() => { setOptions(undefined); setProfile(undefined); }}><Text style={styles.author}>Close</Text></Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  threadTools: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 14, backgroundColor: colors.surfaceSoft },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, color: colors.ink, fontSize: 15, minHeight: 44 },
  quoted: { marginBottom: 7, borderLeftWidth: 3, borderColor: colors.forest, backgroundColor: colors.surfaceSoft, borderRadius: 7, padding: 7 },
  quotedOwn: { backgroundColor: '#0002', borderColor: '#b7c9bf' },
  replyBar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: colors.surfaceSoft },
  replyText: { flex: 1, gap: 3, paddingVertical: 8 },
  scrim: { flex: 1, backgroundColor: '#07162399', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, padding: 22, gap: 8, borderTopLeftRadius: 25, borderTopRightRadius: 25 },
  sheetAction: { minHeight: 46, alignItems: 'flex-start', justifyContent: 'center' },
  profileName: { color: colors.ink, fontSize: 23, fontFamily: type.display },
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  messageList: { flex: 1, minHeight: 0, width: '100%' },
  messageContent: { flexGrow: 1, width: '100%', maxWidth: 760, alignSelf: 'center', padding: 14, paddingBottom: 24 },
  messageContentEmpty: { flexGrow: 1, justifyContent: 'center' },
  day: { alignSelf: 'center', color: colors.body, backgroundColor: colors.surfaceSoft, borderRadius: 99, fontSize: 12, fontWeight: '700', marginVertical: 10, paddingVertical: 4, paddingHorizontal: 10 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, justifyContent: 'flex-start', marginTop: 4 },
  groupStart: { marginTop: 12 },
  avatarSpace: { width: 32 },
  messageRowOwn: { justifyContent: 'flex-end' },
  bubble: { flexShrink: 1, maxWidth: '82%', minWidth: 84, paddingHorizontal: 13, paddingTop: 10, paddingBottom: 7, borderRadius: 17 },
  bubbleOther: { borderBottomLeftRadius: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  bubbleOwn: { borderBottomRightRadius: 5, backgroundColor: colors.button },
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
  retry: { minHeight: 42, justifyContent: 'center', marginTop: 14, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.button },
  retryText: { color: colors.white, fontSize: 11, fontWeight: '900' },
  emptyCard: { alignItems: 'center', padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  emptyTitle: { marginBottom: 6, color: colors.ink, fontSize: 15, fontWeight: '900' },
  inlineError: { marginHorizontal: 14, marginBottom: 6, color: colors.red, fontSize: 10 },
  composer: { width: '100%', maxWidth: 760, minHeight: 66, flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'center', gap: 9, paddingHorizontal: 13, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  input: { flex: 1, maxHeight: 120, minHeight: 44, paddingHorizontal: 13, paddingTop: 11, paddingBottom: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.canvas, color: colors.ink, fontSize: 13, lineHeight: 18 },
  sendButton: { minWidth: 60, height: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.button },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: colors.white, fontSize: 13, fontWeight: '800' },
});
