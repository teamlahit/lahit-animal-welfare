import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ValleyIcon, type ArtName } from './ValleyArt';
import { type, useValley } from './theme';

export type DockTab = { key: string; label: string; art?: ArtName; badge?: number; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void };
export default function ValleyDock({ tabs, active }: { tabs: readonly DockTab[]; active: string }) {
  const { colors, night } = useValley();
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {tabs.map(tab => {
        const selected = tab.key === active;
        const color = selected ? colors.terracotta : colors.body;
        return (
          <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} unread` : tab.label} onPress={tab.onPress}
            style={({ pressed }) => [styles.tab, selected && { backgroundColor: night ? colors.surfaceSoft : colors.amberSoft }, pressed && styles.pressed]}>
            {tab.art ? <ValleyIcon name={tab.art} size={39} /> :
              <View style={[styles.icon, { backgroundColor: colors.surfaceSoft }]}>
                <Ionicons name={tab.icon ?? 'paw-outline'} size={22} color={color} />
              </View>}
            {!!tab.badge && <View style={styles.badge}><Text style={styles.badgeText}>{tab.badge > 99 ? '99+' : tab.badge}</Text></View>}
            <Text numberOfLines={1} style={[styles.label, { color }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: 0, right: 6, backgroundColor: '#b93c19', borderRadius: 10, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' },
  badgeText: { color: '#fffdf7', fontSize: 10, fontFamily: type.bold },
  bar: { flexDirection: 'row', alignSelf: 'center', width: '94%', maxWidth: 520, borderWidth: 1, borderRadius: 24, padding: 5, marginVertical: 8, elevation: 3 },
  tab: { flex: 1, minWidth: 0, minHeight: 57, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.95 }] },
  icon: { width: 33, height: 33, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  label: { fontFamily: type.bold, fontSize: 11 },
});
