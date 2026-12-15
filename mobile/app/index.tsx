import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NotificationSettings from '../components/NotificationSettings';
import { useSession } from '../lib/session';
import FieldHero, { Cover } from '../components/FieldHero';
import { type, useScreenStyles } from '../components/theme';
import { ValleyIcon } from '../components/ValleyArt';
import ValleyDock from '../components/ValleyDock';
import type { Palette } from '../components/theme';
import { bookmarkIds, saveBookmarks, loadStories, readIds, recentStories, savedStories, saveReadIds, type Story } from '../lib/stories';

const services = [
  ['adopt', 'Adopt', '/adoption'],
  ['volunteer', 'Volunteer', '/volunteer'],
  ['donate', 'Donate', '/donate'],
] as const;

export default function IndexScreen() {
  const { status } = useSession();
  const team = status === 'signedIn';
  const router = useRouter();
  const s = useScreenStyles(makeStyles);
  const [tab, setTab] = useState<'Home' | 'Stories' | 'Saved'>('Home');
  const stories = tab !== 'Home';
  const savedOnly = tab === 'Saved';
  const [saved, setSaved] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const reading = useRef({ height: 0, content: 0, offset: 0 });
  function updateProgress(change: Partial<typeof reading.current>) {
    const { height, content, offset } = Object.assign(reading.current, change);
    if (content && height) setProgress(Math.min(1, (Math.max(0, offset) + height) / content));
  }
  useEffect(() => { void bookmarkIds().then(setSaved); }, []);
  const [posts, setPosts] = useState(() => recentStories() || []);
  const [seen, setSeen] = useState<string[]>([]);
  const { alerts } = useLocalSearchParams<{ alerts?: string }>();
  const [panel, setPanel] = useState<Story | 'alerts' | null>(alerts === 'open' ? 'alerts' : null);
  function closePanel() {
    setPanel(null);
    if (alerts === 'open') {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }
  }
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [reduced, setReduced] = useState(true);
  const unread = posts.filter(p => !seen.includes(p._id));

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);

  const refresh = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      setPosts(await loadStories(force));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
      setLoaded(true);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    void readIds().then(ids => { if (active) setSeen(ids); });
    if (!recentStories()) void savedStories().then(saved => {
      if (active && !recentStories()) setPosts(saved);
    });
    void refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; sub.remove(); };
  }, [refresh]));

  function open(post: Story) {
    reading.current = { height: 0, content: 0, offset: 0 };
    setProgress(0);
    setPanel(post);
    if (!seen.includes(post._id)) {
      const ids = [post._id, ...seen];
      setSeen(ids);
      void saveReadIds(ids);
    }
  }

  const article = panel && panel !== 'alerts' ? panel : null;
  const bookmarked = article && saved.includes(article._id);
  function bookmark() {
    if (!article) return;
    const next = bookmarked ? saved.filter(id => id !== article._id) : [article._id, ...saved];
    setSaved(next);
    void saveBookmarks(next);
  }

  function row(post: Story) {
    return (
      <Pressable key={post._id} accessibilityRole="button" style={s.row} onPress={() => open(post)}>
        <View style={s.thumb}><Cover post={post} /></View>
        <View style={s.flex}>
          <Text style={s.title}>{post.title}</Text>
          <Text style={s.category}>{post.category}</Text>
        </View>
        <Ionicons name="chevron-forward" size={19} color={s.title.color} />
      </Pressable>
    );
  }

  const visible = stories ? posts.filter(p => !savedOnly || saved.includes(p._id)) : [posts.find(post => post.featured) ?? posts[0]].filter((post): post is Story => !!post);
  return (
    <SafeAreaView style={s.page}>
      <View style={s.shell}>
        <ScrollView key={tab} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh(true)} />}>
          {!stories && <>
            <FieldHero team={team} loading={status === 'loading'}
              alerts={() => setPanel('alerts')} profile={() => router.navigate('/login')} />
            <Pressable accessibilityRole="button" onPress={() => router.push('/report')} style={({ pressed }) => [s.report, pressed && { opacity: .8 }]}>
              <ValleyIcon name="siren" size={66} />
              <Text style={s.reportText}>Report a rescue</Text>
              <Ionicons name="arrow-forward-circle" size={30} color="#fffdf7" />
            </Pressable>
            <View style={s.actions}>
              {services.map(([icon, label, path], i) => (
                <Pressable accessibilityRole="button" key={path} onPress={() => router.push(path)}
                  style={({ pressed }) => [s.action, !!i && s.divider, pressed && { opacity: 0.6 }]}>
                  <ValleyIcon name={icon} size={75} />
                  <Text style={s.actionText}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </>}
          <View style={s.content}>
            {stories && <View style={s.top}>
              <Text accessibilityRole="header" style={s.heading}>{savedOnly ? 'Saved stories' : 'From the field'}</Text>
              {!savedOnly && <Pressable style={s.icon} accessibilityLabel="Story notifications" onPress={() => setPanel('alerts')}>
                <Ionicons name="notifications-outline" size={22} color={s.title.color} />
              </Pressable>}
            </View>}
            {error && <Pressable onPress={() => void refresh(true)}><Text style={s.actionText}>{posts.length ? 'Showing saved stories.' : 'Could not load stories.'} Tap to retry.</Text></Pressable>}
            {!stories && !!visible.length && <View style={s.top}><Text style={s.heading}>From the field</Text><Pressable onPress={() => setTab('Stories')}><Text style={s.category}>All stories ›</Text></Pressable></View>}
            {loaded && !error && !visible.length && (stories || !posts.length) && <Text style={s.category}>{stories && savedOnly ? 'Bookmarks are saved on this device.' : 'No stories published yet.'}</Text>}
            {visible.map(row)}
          </View>
        </ScrollView>
        <ValleyDock active={tab} tabs={[
          { key: 'Home', label: 'Home', art: 'home', onPress: () => setTab('Home') },
          { key: 'Stories', label: 'Stories', art: 'stories', onPress: () => setTab('Stories') },
          { key: 'Saved', label: 'Saved', art: 'saved', onPress: () => setTab('Saved') },
          ...(team ? [{ key: 'Team', label: 'Team', art: 'team' as const, onPress: () => router.navigate('/cases') }] : []),
        ]} />
      </View>
      <Modal visible={!!panel} animationType={reduced ? 'none' : 'slide'} onRequestClose={closePanel}>
        <SafeAreaView style={s.page}>
          <View style={s.shell}>
            <View style={s.top}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" style={s.icon} onPress={closePanel}>
                <Ionicons name="arrow-back" size={22} color={s.title.color} />
              </Pressable>
              <Text style={s.title}>{article ? 'Field stories' : 'Notifications'}</Text>
              {article ? <Pressable accessibilityRole="button" accessibilityLabel="Bookmark" accessibilityState={{ selected: !!bookmarked }} style={s.icon} onPress={bookmark}>
                <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} color={s.title.color} size={23} />
              </Pressable> : <View style={s.icon} />}
            </View>
            <ScrollView key={article?._id || 'alerts'} contentContainerStyle={s.content} scrollEventThrottle={32}
              onLayout={article ? e => updateProgress({ height: e.nativeEvent.layout.height }) : undefined}
              onContentSizeChange={article ? (_, content) => updateProgress({ content }) : undefined}
              onScroll={article ? e => updateProgress({ offset: e.nativeEvent.contentOffset.y }) : undefined}>
              {article ? <>
                <Text style={s.label}>{article.category}</Text>
                <Text accessibilityRole="header" style={s.headline}>{article.title}</Text>
                <Text style={s.date}>{new Date(article.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
                <View style={s.cover}><Cover post={article} /></View>
                {article.content.split(/\n\s*\n/).map((text, i) => <Text key={i} selectable style={i ? s.body : s.lead}>{text}</Text>)}
              </> : <>
                {team && <NotificationSettings />}
                <Text style={s.heading}>Unread stories</Text>
                {unread.map(row)}
                {!unread.length && <Text style={s.category}>{error ? 'Stories unavailable offline.' : loaded ? 'You’re all caught up.' : 'Checking for stories…'}</Text>}
              </>}
            </ScrollView>
            {article && <View style={s.track}><View style={{ height: 5, backgroundColor: s.title.color, width: `${progress * 100}%` }} /></View>}
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  shell: { width: '100%', maxWidth: 640, flex: 1, alignSelf: 'center' },
  flex: { flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 9 },
  content: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  report: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.rescueAmber, marginTop: -42, marginHorizontal: 20, borderRadius: 24, paddingLeft: 6, paddingRight: 14, minHeight: 62, elevation: 4 },
  reportText: { flex: 1, fontFamily: type.display, fontSize: 23, color: '#fffdf7' },
  actions: { flexDirection: 'row', paddingVertical: 21 },
  action: { flex: 1, alignItems: 'center', gap: 5 },
  divider: { borderLeftWidth: 1, borderColor: colors.border },
  actionText: { fontFamily: 'DMBold', fontSize: 16, color: colors.ink },
  heading: { fontFamily: type.display, color: colors.ink, fontSize: 25, letterSpacing: -1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surfaceSoft, padding: 10, borderRadius: 20 },
  title: { color: colors.ink, fontFamily: 'DMBold', fontSize: 17, letterSpacing: -0.4 },
  category: { color: colors.ink, fontFamily: 'DM', fontSize: 13, marginTop: 5 },
  thumb: { width: 84, height: 84, borderRadius: 15, overflow: 'hidden' },
  cover: { height: 260, backgroundColor: colors.surfaceSoft, borderRadius: 20, overflow: 'hidden' },
  label: { fontFamily: 'DMBold', color: colors.ink, textTransform: 'uppercase', letterSpacing: 2, fontSize: 13, marginTop: 12 },
  headline: { fontFamily: type.display, fontSize: 32, lineHeight: 37, color: colors.ink },
  date: { fontFamily: 'DM', color: colors.ink, fontSize: 15 },
  lead: { fontFamily: 'DMBold', fontSize: 21, lineHeight: 27, color: colors.ink },
  body: { fontFamily: 'DM', fontSize: 18, lineHeight: 27, color: colors.ink },
  track: { margin: 17, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.border },
});
