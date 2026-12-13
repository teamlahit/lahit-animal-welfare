import { useSyncExternalStore } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { colors } from './theme';
import { notificationCategories } from '../lib/notifications';
import type { NotificationCategory, NotificationStore } from '../lib/notification-store';
import { useNotificationStore } from './NotificationSettingsProvider';

const categories = Object.keys(notificationCategories) as NotificationCategory[];

export default function NotificationSettings() {
  const store = useNotificationStore();
  if (!store) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Push notifications</Text>
        <Text style={styles.hint}>Push alerts aren’t available in this build.</Text>
      </View>
    );
  }
  return <NotificationControls store={store} />;
}

function NotificationControls({ store }: { store: NotificationStore }) {
  const { state, saving, error, registration } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const hasEnabled = !!state && Object.values(state.preferences).some(Boolean);
  const status = saving ? 'Saving changes…' :
    !state && !error ? 'Loading alert settings…' :
    state && !state.configured ? 'Push alerts are currently unavailable.' :
    hasEnabled && registration === 'connecting' ? 'Connecting this device…' : '';

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Push notifications</Text>
      <Text style={styles.hint}>Choose which alerts appear on this device.</Text>
      {categories.map((category) => (
        <View style={styles.row} key={category}>
          <View style={styles.copy}>
            <Text style={styles.label}>{notificationCategories[category].label}</Text>
            <Text style={styles.hint}>{notificationCategories[category].detail}</Text>
          </View>
          <Switch
            accessibilityLabel={notificationCategories[category].label}
            disabled={!state?.configured}
            value={state?.preferences[category] ?? false}
            onValueChange={(enabled) => store.setPreference(category, enabled)}
            trackColor={{ true: colors.forest, false: colors.border }}
          />
        </View>
      ))}
      {status ? <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text> : null}
      {hasEnabled && registration === 'blocked' ? (
        <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings().catch(() => {})}>
          <Text style={styles.link}>Allow notifications in Android settings</Text>
        </Pressable>
      ) : null}
      {hasEnabled && registration === 'failed' ? (
        <View accessibilityRole="alert">
          <Text style={styles.error}>Could not connect push alerts on this device.</Text>
          <Pressable accessibilityRole="button" onPress={() => store.refreshRegistration()}><Text style={styles.link}>Retry connection</Text></Pressable>
        </View>
      ) : null}
      {error ? (
        <View accessibilityRole="alert">
          <Text style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => store.retry()}><Text style={styles.link}>Retry</Text></Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  title: { color: colors.ink, fontSize: 17, fontWeight: '800', marginBottom: 5 },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 58, marginTop: 8, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  copy: { flex: 1 },
  label: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  link: { color: colors.forest, fontWeight: '700', paddingVertical: 12, minHeight: 44 },
  error: { color: colors.red, marginTop: 10 },
  status: { color: colors.muted, fontSize: 12, marginTop: 8 },
});
