import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BottomNav from '../components/BottomNav';
import BrandLockup from '../components/BrandLockup';
import { colors } from '../components/theme';
import { useSession } from '../lib/session';

function roleLabel(role?: string) {
  if (role === 'admin') return 'Administrator';
  if (role === 'editor') return 'Co-admin';
  return 'Volunteer';
}

export default function ProfileScreen() {
  const router = useRouter();
  const { logout, status, user } = useSession();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
  }, [router, status]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      router.replace('/login');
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
      <View style={styles.topBar}><BrandLockup compact /></View>
      {status === 'loading' ? (
        <View style={styles.loading}><ActivityIndicator size="large" color={colors.forest} /><Text style={styles.bodyText}>Loading your profile…</Text></View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
          <Text accessibilityRole="header" style={styles.title}>Profile</Text>
          <View style={styles.profileCard}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{(user?.name?.trim() || user?.email || 'L').charAt(0).toUpperCase()}</Text></View>
            <Text style={styles.name}>{user?.name || 'LAHIT team member'}</Text>
            <Text style={styles.email}>{user?.email || ''}</Text>
            <View style={styles.rolePill}><Text style={styles.roleText}>{roleLabel(user?.role)}</Text></View>
          </View>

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
          <Text style={styles.footer}>LAHIT Animal Welfare Group</Text>
        </ScrollView>
      )}
      <BottomNav active="profile" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 64, justifyContent: 'center', paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 20, paddingBottom: 28 },
  eyebrow: { marginTop: 8, color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 6, marginBottom: 16, color: colors.ink, fontSize: 28, fontWeight: '900', letterSpacing: -0.8 },
  profileCard: { alignItems: 'center', padding: 23, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  avatar: { width: 66, height: 66, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: '#e9eee7' },
  avatarText: { color: colors.forest, fontSize: 25, fontWeight: '900' },
  name: { marginTop: 13, color: colors.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' },
  email: { marginTop: 4, color: colors.body, fontSize: 12, textAlign: 'center' },
  rolePill: { marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: colors.surfaceSoft },
  roleText: { color: colors.forest, fontSize: 10, fontWeight: '900' },
  sectionCard: { marginTop: 14, padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  sectionHint: { marginTop: 5, color: colors.muted, fontSize: 11, lineHeight: 17 },
  capabilityList: { marginTop: 12, gap: 10 },
  capabilityRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  checkMark: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center', borderRadius: 7, backgroundColor: '#e8f1e9' },
  checkText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  capabilityText: { color: colors.body, fontSize: 12, fontWeight: '700' },
  signOut: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 20, borderRadius: 15, backgroundColor: colors.redSoft },
  signOutPressed: { opacity: 0.8 },
  signOutIcon: { color: colors.red, fontSize: 16, fontWeight: '900' },
  signOutText: { color: colors.red, fontSize: 12, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  footer: { marginTop: 20, color: colors.muted, fontSize: 10, textAlign: 'center' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bodyText: { color: colors.body, fontSize: 12 },
});
