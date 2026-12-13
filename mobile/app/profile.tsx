import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import BottomNav from '../components/BottomNav';
import NotificationSettings from '../components/NotificationSettings';
import MemberAvatar from '../components/MemberAvatar';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { colors, workspace } from '../components/theme';
import { useSession, type MobileUser } from '../lib/session';
import { notificationSettingsAvailable } from '../lib/notifications';

function roleLabel(role?: string) {
  if (role === 'admin') return 'Administrator';
  if (role === 'editor') return 'Co-admin';
  return 'Volunteer';
}

export default function ProfileScreen() {
  const router = useRouter();
  const { logout, status, user, apiFetch, readCache, updateProfile } = useSession();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (status === 'signedOut') router.replace('/');
  }, [router, status]);

  useFocusEffect(useCallback(() => {
    if (status !== 'signedIn') return;
    let active = true;
    void readCache.load('me', 60000, () => apiFetch<{ data: MobileUser }>('me')).then(({ data }) => {
      if (active) updateProfile(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [apiFetch, readCache, status, updateProfile]));

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  const capabilities = user?.role === 'admin'
    ? ['Full case access', 'Close cases', 'Manage volunteers']
    : user?.role === 'editor'
      ? [
        ...(user.capabilities.includes('cases:dispatch') ? ['Close cases'] : []),
        ...(user.capabilities.includes('volunteers:manage') ? ['Manage volunteers'] : []),
      ]
      : ['Browse open cases', 'Post field updates', 'Submit rescue reports'];

  return (
    <SafeAreaView style={styles.page}>
      <WorkspaceHeader title="Profile" />
      {status === 'loading' ? (
        <View style={styles.loading}><ActivityIndicator size="large" color={colors.forest} /><Text style={styles.bodyText}>Loading your profile…</Text></View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.profileCard}>
            <View style={styles.profileIdentity}>
              <MemberAvatar name={user?.name || 'LAHIT team member'} uri={user?.avatarUrl} size={64} />
              <View style={styles.identityCopy}>
                <Text style={styles.name}>{user?.name || 'LAHIT team member'}</Text>
                <Text style={styles.email}>{user?.email || ''}</Text>
                <View style={styles.rolePill}><Text style={styles.roleText}>{roleLabel(user?.role)}</Text></View>
              </View>
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push('/profile-edit')} style={styles.editButton}><Text style={styles.editText}>Edit profile</Text></Pressable>
          </View>

          {notificationSettingsAvailable && status === 'signedIn' ? <NotificationSettings /> : null}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Your access</Text>
            <Text style={styles.sectionHint}>{user?.role === 'editor' ? 'Co-admin access is limited by the capabilities granted to this account.' : 'Your account is active for the LAHIT Connect workspace.'}</Text>
            <View style={styles.capabilityList}>
              {capabilities.map((capability) => (
                <View key={capability} style={styles.capabilityRow}>
                  <View style={styles.checkMark}><Text style={styles.checkText}>✓</Text></View>
                  <Text style={styles.capabilityText}>{capability}</Text>
                </View>
              ))}
            </View>
          </View>

          <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void signOut()} style={({ pressed }) => [styles.signOut, pressed && styles.signOutPressed, signingOut && styles.disabled]}>
            <Text style={styles.signOutIcon}>↪</Text>
            <Text style={styles.signOutText}>{signingOut ? 'Signing out…' : 'Sign out'}</Text>
          </Pressable>
        </ScrollView>
      )}
      <BottomNav active="profile" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: workspace.gutter, paddingTop: workspace.topSpacing, paddingBottom: 28 },
  profileCard: { padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: workspace.cardRadius, backgroundColor: colors.surface },
  profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  identityCopy: { flex: 1, minWidth: 0 },
  editButton: { minHeight: 44, alignSelf: 'flex-start', marginTop: 16, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSoft },
  editText: { color: colors.forestDeep, fontSize: 14, fontWeight: '800' },
  name: { color: colors.ink, fontSize: 21, fontWeight: '900' },
  email: { marginTop: 4, color: colors.body, fontSize: 13 },
  rolePill: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, backgroundColor: colors.surfaceSoft },
  roleText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  sectionCard: { marginTop: 14, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  sectionHint: { marginTop: 5, color: colors.muted, fontSize: 13, lineHeight: 19 },
  capabilityList: { marginTop: 12, gap: 10 },
  capabilityRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  checkMark: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: '#e8f1e9' },
  checkText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  capabilityText: { color: colors.body, fontSize: 12, fontWeight: '700' },
  signOut: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 16, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  signOutPressed: { opacity: 0.8 },
  signOutIcon: { color: colors.red, fontSize: 16, fontWeight: '900' },
  signOutText: { color: colors.red, fontSize: 12, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bodyText: { color: colors.body, fontSize: 12 },
});
