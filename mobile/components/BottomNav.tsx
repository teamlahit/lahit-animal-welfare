import { useEffect, useState } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ValleyDock from './ValleyDock';
import { useSession } from '../lib/session';

export type NavigationTab = 'cases' | 'chat' | 'report' | 'volunteers' | 'profile';

export default function BottomNav({ active }: { active: NavigationTab }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Platform.OS !== 'web' && Keyboard.isVisible());
  const canManage = user?.role === 'admin' || user?.capabilities.includes('volunteers:manage');

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardVisible || !user) return null;

  const tabs = [
    { key: 'home', label: 'Home', icon: 'home-outline', route: '/' },
    { key: 'cases', label: 'Cases', icon: 'folder-outline', route: '/cases' },
    { key: 'chat', label: 'Chat', icon: 'chatbubble-outline', route: '/chat' },
    ...(canManage ? [{ key: 'volunteers', label: 'Team', icon: 'people-outline', route: '/volunteers' } as const] : []),
    { key: 'profile', label: 'Profile', icon: 'person-outline', route: '/profile' },
  ] as const;

  return (
    <View style={{ marginBottom: -insets.bottom, paddingBottom: insets.bottom }}>
      <ValleyDock active={active} tabs={tabs.map(tab => ({
        ...tab,
        art: tab.key === 'home' ? 'home' : tab.key === 'volunteers' ? 'team' : undefined,
        onPress: () => router.navigate(tab.route),
      }))} />
    </View>
  );
}
