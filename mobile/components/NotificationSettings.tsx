import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { colors } from './theme';
import {
  firebaseInBuild, notificationCategories, readNotificationState, saveNotificationPreference,
} from '../lib/notifications';
import type { NotificationCategory, NotificationState } from '../lib/notifications';
import { useSession } from '../lib/session';

const categories = Object.keys(notificationCategories) as NotificationCategory[];

export default function NotificationSettings() {
  const { apiFetch, user, status } = useSession();
  const [state, setState] = useState<NotificationState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setState(await readNotificationState(apiFetch));
    } catch {
      setError('Could not load notification preferences.');
    }
  }, [apiFetch]);

  useFocusEffect(useCallback(() => {
    if (firebaseInBuild && status === 'signedIn') void load();
  }, [load, status, user?.id]));

  async function change(category: NotificationCategory, enabled: boolean) {
    if (!user || saving) return;
    setSaving(true);
    setError('');
    try {
      setState(await saveNotificationPreference(apiFetch, user.id, category, enabled));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the preference.');
    } finally {
      setSaving(false);
    }
  }

  const needsSystemPermission = state?.configured && firebaseInBuild && !state.registered &&
    Object.values(state.preferences).some(Boolean);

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
            disabled={!state?.configured || saving}
            value={state?.preferences[category] ?? false}
            onValueChange={(enabled) => void change(category, enabled)}
            trackColor={{ true: colors.forest, false: colors.border }}
          />
        </View>
      ))}
      {!firebaseInBuild ? <Text style={styles.hint}>Push alerts aren’t available in this build.</Text> : null}
      {state && firebaseInBuild && !state.configured ? <Text style={styles.hint}>Push alerts are currently unavailable.</Text> : null}
      {needsSystemPermission ? (
        <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()}>
          <Text style={styles.link}>Allow notifications in Android settings</Text>
        </Pressable>
      ) : null}
      {error ? (
        <View accessibilityRole="alert">
          <Text style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.link}>Refresh settings</Text></Pressable>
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
});
