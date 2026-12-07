import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './theme';
import { useSession } from '../lib/session';

export type NavigationTab = 'cases' | 'chat' | 'report' | 'volunteers' | 'profile';

export default function BottomNav({ active }: { active: NavigationTab }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const canReport = user?.role === 'admin' || user?.role === 'editor' || user?.role === 'volunteer';
  const canManage = user?.role === 'admin' || user?.capabilities.includes('volunteers:manage');

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardVisible) return null;

  const casesLabel = user?.role === 'volunteer' ? 'Cases' : 'Inbox';
  const tabs: Array<{ key: NavigationTab; label: string; glyph: 'cases' | 'chat' | 'report' | 'team' | 'profile'; route: string }> = [
    { key: 'cases', label: casesLabel, glyph: 'cases', route: '/cases' },
    { key: 'chat', label: 'Chat', glyph: 'chat', route: '/chat' },
    ...(canReport ? [{ key: 'report' as const, label: 'Report', glyph: 'report' as const, route: '/report' }] : []),
    ...(canManage ? [{ key: 'volunteers' as const, label: 'Manage', glyph: 'team' as const, route: '/volunteers' }] : []),
    { key: 'profile', label: 'Profile', glyph: 'profile', route: '/profile' },
  ];

  return (
    <View style={[styles.bar, { marginBottom: -insets.bottom, paddingBottom: Math.max(7, insets.bottom) }]}>
      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const selected = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onPress={() => router.navigate(tab.route as '/cases' | '/chat' | '/report' | '/volunteers' | '/profile')}
              style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
            >
              <TabGlyph glyph={tab.glyph} active={selected} />
              <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabGlyph({ glyph, active }: { glyph: 'cases' | 'chat' | 'report' | 'team' | 'profile'; active: boolean }) {
  return (
    <View style={[styles.glyphBox, active && styles.glyphBoxActive]}>
      {glyph === 'cases' ? <View style={styles.gridGlyph}>{[0, 1, 2, 3].map((cell) => <View key={cell} style={[styles.gridCell, active && styles.glyphActive]} />)}</View> : null}
      {glyph === 'report' ? <View style={[styles.addGlyph, active && styles.addGlyphActive]}><Text style={[styles.addText, active && styles.addTextActive]}>＋</Text></View> : null}
      {glyph === 'chat' ? <View style={[styles.chatGlyph, active && styles.chatGlyphActive]}><View style={[styles.chatLine, active && styles.chatLineActive]} /><View style={[styles.chatLine, styles.chatLineShort, active && styles.chatLineActive]} /></View> : null}
      {glyph === 'team' ? (
        <View style={styles.peopleGlyph}>
          <View style={[styles.personHead, styles.personHeadLeft, active && styles.glyphActive]} />
          <View style={[styles.personHead, styles.personHeadRight, active && styles.glyphActive]} />
          <View style={[styles.personBody, styles.personBodyLeft, active && styles.glyphActive]} />
          <View style={[styles.personBody, styles.personBodyRight, active && styles.glyphActive]} />
        </View>
      ) : null}
      {glyph === 'profile' ? <View style={[styles.profileGlyph, active && styles.profileGlyphActive]}><View style={[styles.profileHead, active && styles.profileShapeActive]} /><View style={[styles.profileBody, active && styles.profileShapeActive]} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { width: '100%', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  tabs: { width: '100%', maxWidth: 760, minHeight: 64, flexDirection: 'row', alignSelf: 'center', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 8 },
  tab: { minWidth: 60, minHeight: 58, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 14 },
  tabPressed: { backgroundColor: colors.surfaceSoft },
  glyphBox: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  glyphBoxActive: { backgroundColor: '#e9eee7' },
  gridGlyph: { width: 17, height: 17, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  gridCell: { width: 7, height: 7, borderWidth: 1.7, borderColor: colors.muted, borderRadius: 2 },
  glyphActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  addGlyph: { width: 19, height: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1.8, borderColor: colors.muted, borderRadius: 7 },
  addGlyphActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  addText: { marginTop: -3, color: colors.muted, fontSize: 18, fontWeight: '500', lineHeight: 20 },
  addTextActive: { color: colors.white },
  chatGlyph: { width: 21, height: 17, justifyContent: 'center', gap: 3, paddingHorizontal: 4, borderWidth: 1.7, borderColor: colors.muted, borderRadius: 6 },
  chatGlyphActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  chatLine: { height: 1.5, backgroundColor: colors.muted },
  chatLineShort: { width: '65%' },
  chatLineActive: { backgroundColor: colors.white },
  peopleGlyph: { width: 23, height: 22, position: 'relative' },
  personHead: { position: 'absolute', top: 1, width: 8, height: 8, borderWidth: 1.6, borderColor: colors.muted, borderRadius: 99 },
  personHeadLeft: { left: 3 },
  personHeadRight: { right: 3 },
  personBody: { position: 'absolute', bottom: 1, width: 11, height: 8, borderWidth: 1.6, borderColor: colors.muted, borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomWidth: 0 },
  personBodyLeft: { left: 0 },
  personBodyRight: { right: 0 },
  profileGlyph: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1.7, borderColor: colors.muted, borderRadius: 99 },
  profileGlyphActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  profileHead: { width: 6, height: 6, borderWidth: 1.3, borderColor: colors.muted, borderRadius: 99 },
  profileBody: { width: 11, height: 5, marginTop: 2, borderWidth: 1.2, borderColor: colors.muted, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomWidth: 0 },
  profileShapeActive: { borderColor: colors.white },
  tabLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  tabLabelActive: { color: colors.forest, fontWeight: '900' },
});
