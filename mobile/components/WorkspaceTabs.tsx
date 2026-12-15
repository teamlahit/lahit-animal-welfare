import { usePathname, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useRef, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../lib/session';
import { useChatUnread } from './ChatUnreadProvider';
import ValleyDock, { type DockTab } from './ValleyDock';
import WorkspaceHeader from './WorkspaceHeader';
import { useValley } from './theme';

const paths = ['/cases', '/chat', '/volunteers', '/profile'] as const;
const Motion = createContext({ path: '', direction: 0, id: 0 });

export function WorkspaceTabs({ children }: PropsWithChildren) {
  const pathname = usePathname();
  const router = useRouter();
  const { counts } = useChatUnread();
  const { user, status } = useSession();
  const { colors } = useValley();
  const transition = useRef({ path: '', direction: 0, id: 0 });
  const previousPath = useRef(pathname);
  const manage = user?.role === 'admin' || user?.capabilities.includes('volunteers:manage');
  const active = status === 'signedIn' && paths.some(path => path === pathname) && (pathname !== '/volunteers' || manage);
  useEffect(() => {
    if (pathname !== previousPath.current && transition.current.path !== pathname) {
      transition.current = { path: '', direction: 0, id: transition.current.id };
    }
    previousPath.current = pathname;
  }, [pathname]);
  const motion = transition.current;

  const tabs: DockTab[] = [
    { key: '/', label: 'Home', art: 'home', onPress: () => router.navigate('/') },
    { key: '/cases', label: 'Cases', icon: 'folder-outline', onPress: () => select('/cases') },
    { key: '/chat', label: 'Chat', badge: counts.team + counts.staff, icon: 'chatbubble-outline', onPress: () => select('/chat') },
    ...(manage ? [{ key: '/volunteers', label: 'Team', art: 'team' as const, onPress: () => select('/volunteers') }] : []),
    { key: '/profile', label: 'Profile', icon: 'person-outline', onPress: () => select('/profile') },
  ];
  function select(path: typeof paths[number]) {
    if (path === pathname) return;
    const from = tabs.findIndex(tab => tab.key === pathname);
    const to = tabs.findIndex(tab => tab.key === path);
    transition.current = { path, direction: Math.sign(to - from), id: transition.current.id + 1 };
    router.navigate(path);
  }

  const title = pathname === '/cases' ? (user?.role === 'volunteer' ? 'Rescue cases' : 'Rescue inbox')
    : pathname === '/chat' ? 'Chats' : pathname === '/volunteers' ? 'Volunteers' : 'Profile';
  return (
    <Motion.Provider value={motion}>
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        {active && <SafeAreaView edges={['top', 'left', 'right']}><WorkspaceHeader title={title} illustration={pathname === '/cases' ? 'volunteer' : undefined} /></SafeAreaView>}
        <View style={{ flex: 1 }}>{children}</View>
        {active && <SafeAreaView edges={['bottom', 'left', 'right']}><ValleyDock tabs={tabs} active={pathname} /></SafeAreaView>}
      </View>
    </Motion.Provider>
  );
}

export function WorkspaceBody({ children, route }: PropsWithChildren<{ route: string }>) {
  const motion = useContext(Motion);
  const direction = motion.path === route ? motion.direction : 0;
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!direction) { progress.setValue(1); return; }
    let mounted = true;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted || reduced) return;
      progress.setValue(0);
      animation = Animated.timing(progress, { toValue: 1, duration: 180, useNativeDriver: true });
      animation.start();
    }).catch(() => {});
    return () => { mounted = false; animation?.stop(); };
  }, [direction, motion.id, progress]);
  return <Animated.View style={{ flex: 1, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [.7, 1] }),
    transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [direction * 18, 0] }) }] }}>{children}</Animated.View>;
}
