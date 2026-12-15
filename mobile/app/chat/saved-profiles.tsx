import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MemberAvatar from '../../components/MemberAvatar';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { type, useValley } from '../../components/theme';
import { readSavedProfiles, writeSavedProfiles, type SavedProfile } from '../../lib/saved-profiles';
import { useSession } from '../../lib/session';

export default function SavedProfilesScreen() {
  const { user, status } = useSession();
  const { colors } = useValley();
  const router = useRouter();
  const [profiles, setProfiles] = useState<SavedProfile[]>([]);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (status === 'signedOut') router.replace('/login');
    if (user) void readSavedProfiles(user.id).then(items => { if (active) setProfiles(items); });
    return () => { active = false; };
  }, [user?.id, status, router]));
  async function remove(id: string) {
    if (!user || saving) return;
    setSaving(true);
    setError(false);
    const items = profiles.filter(profile => profile.authorId !== id);
    try {
      await writeSavedProfiles(user.id, items);
      setProfiles(items);
    } catch {
      setError(true);
    } finally { setSaving(false); }
  }

  return (
    <SafeAreaView style={[styles.page, { backgroundColor: colors.canvas }]}>
      <WorkspaceHeader title="Saved profiles" backLabel="Back to chats" onBack={() => router.canGoBack() ? router.back() : router.replace('/chat')} />
      {status === 'signedIn' && <ScrollView contentContainerStyle={styles.content}>
        <Text style={{ color: colors.body }}>Saved on this device for your account.</Text>
        {error && <Text accessibilityRole="alert" style={{ color: colors.red }}>Could not remove the profile. Try again.</Text>}
        {!profiles.length && <Text style={{ color: colors.ink }}>Open a teammate’s profile in a chat to save it here.</Text>}
        {profiles.map(profile => <View key={profile.authorId} style={[styles.row, { backgroundColor: colors.surfaceSoft }]}>
          <MemberAvatar name={profile.authorName} size={48} />
          <View style={styles.identity}>
            <Text style={[styles.name, { color: colors.ink }]}>{profile.authorName}</Text>
            <Text style={{ color: colors.body }}>{profile.authorRole === 'editor' ? 'Staff' : profile.authorRole === 'admin' ? 'Admin' : 'Volunteer'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + profile.authorName} disabled={saving} onPress={() => void remove(profile.authorId)} style={styles.action}>
            <Text style={{ color: colors.terracotta }}>Remove</Text>
          </Pressable>
        </View>)}
      </ScrollView>}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 20, gap: 16 },
  row: { padding: 12, gap: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 19 },
  identity: { flex: 1 },
  name: { fontFamily: type.bold, fontSize: 16 },
  action: { minHeight: 44, justifyContent: 'center' },
});
