import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BottomNav from '../components/BottomNav';
import BrandLockup from '../components/BrandLockup';
import { colors } from '../components/theme';
import { useSession } from '../lib/session';

type Application = {
  _id: string;
  userId: string | null;
  name: string;
  email: string;
  phone?: string;
  location?: string;
  interest?: string[];
  status: 'pending' | 'contacted' | 'approved' | 'rejected';
  accountActive: boolean;
  createdAt: string;
};

type ApplicationsResponse = { success: boolean; data: Application[] };
type VolunteerFilter = 'all' | Application['status'];

const volunteerFilters: Array<{ key: VolunteerFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

function statusColor(status: Application['status']) {
  if (status === 'approved') return colors.forest;
  if (status === 'rejected') return colors.red;
  if (status === 'contacted') return colors.blue;
  return colors.amber;
}

export default function VolunteersScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 1000;
  const router = useRouter();
  const { apiFetch, user } = useSession();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<VolunteerFilter>('all');
  const [error, setError] = useState('');
  const canManage = user?.role === 'admin' || user?.capabilities.includes('volunteers:manage');
  const visibleApplications = statusFilter === 'all'
    ? applications
    : applications.filter((application) => application.status === statusFilter);

  const loadApplications = useCallback(async (pullToRefresh = false) => {
    if (pullToRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await apiFetch<ApplicationsResponse>('volunteers?view=applications&limit=100');
      setApplications(result.data || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load volunteer applications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiFetch]);

  useEffect(() => { void loadApplications(); }, [loadApplications]);

  async function runAction(application: Application, action: 'approve' | 'resend_invite' | 'deactivate' | 'restore') {
    setBusyId(application._id);
    setError('');
    try {
      const result = await apiFetch<{ success: boolean; data: { mailSent?: boolean } }>(
        `volunteers/${application._id}/actions`,
        { method: 'POST', body: JSON.stringify({ action }) },
      );
      if (action === 'approve' || action === 'resend_invite') {
        Alert.alert(result.data?.mailSent ? 'Invitation sent' : 'Invite created', result.data?.mailSent
          ? `The setup link was emailed to ${application.email}.`
          : 'Email delivery is not configured here. Configure mail delivery before this account is used.');
      }
      await loadApplications(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The volunteer action failed.');
    } finally {
      setBusyId(null);
    }
  }

  function confirmAccessChange(application: Application) {
    const action = application.accountActive ? 'deactivate' : 'restore';
    Alert.alert(
      application.accountActive ? 'Deactivate account?' : 'Restore account?',
      application.accountActive
        ? `${application.name} will be signed out and unable to use the app.`
        : `${application.name} will be able to sign in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: application.accountActive ? 'Deactivate' : 'Restore', style: application.accountActive ? 'destructive' : 'default', onPress: () => void runAction(application, action) },
      ],
    );
  }

  if (!canManage) {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.center}><Text style={styles.errorTitle}>Access unavailable</Text><Text style={styles.errorText}>This account cannot manage volunteers.</Text></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={[styles.topBar, isWide && styles.topBarWide]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹  Cases</Text></Pressable>
        <BrandLockup compact />
      </View>
      <View style={[styles.heading, isWide && styles.headingWide]}>
        <Text style={styles.eyebrow}>ADMIN TOOLS</Text>
        <Text accessibilityRole="header" style={styles.title}>Volunteers</Text>
        <Text style={styles.subtitle}>Review applications and manage access to LAHIT Connect.</Text>
      </View>
      {error ? <View accessibilityRole="alert" style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void loadApplications(true)}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {volunteerFilters.map((filter) => {
            const selected = filter.key === statusFilter;
            const count = filter.key === 'all' ? applications.length : applications.filter((application) => application.status === filter.key).length;
            return (
              <Pressable
                key={filter.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setStatusFilter(filter.key)}
                style={[styles.filterChip, selected && styles.filterChipSelected]}
              >
                <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{filter.label}</Text>
                <Text style={[styles.filterCount, selected && styles.filterCountSelected]}>{count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {!loading ? <Text style={styles.resultCount}>{visibleApplications.length} {visibleApplications.length === 1 ? 'application' : 'applications'}</Text> : null}
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.forest} /><Text style={styles.loadingText}>Loading applications…</Text></View>
      ) : (
        <FlatList
          key={isWide ? 'volunteer-grid' : 'volunteer-list'}
          data={visibleApplications}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[visibleApplications.length ? styles.list : styles.emptyList, isWide && styles.listWide]}
          numColumns={isWide ? 2 : 1}
          columnWrapperStyle={isWide ? styles.columnWrapper : undefined}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadApplications(true)} tintColor={colors.forest} />}
          renderItem={({ item }) => {
            const busy = busyId === item._id;
            return (
              <View style={[styles.card, isWide && styles.cardWide]}>
                <View style={styles.cardHeader}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{item.name.trim().charAt(0).toUpperCase()}</Text></View>
                  <View style={styles.identity}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.email}>{item.email}</Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: `${statusColor(item.status)}16` }]}><Text style={[styles.statusText, { color: statusColor(item.status) }]}>{item.status.toUpperCase()}</Text></View>
                </View>
                {item.phone ? <Text style={styles.detail}>Phone  ·  {item.phone}</Text> : null}
                {item.location ? <Text style={styles.detail}>Location  ·  {item.location}</Text> : null}
                {item.interest?.length ? <Text style={styles.detail}>Interested in  ·  {item.interest.join(', ')}</Text> : null}
                <View style={styles.actions}>
                  {item.status !== 'approved' ? (
                    <ActionButton label="Approve & invite" disabled={busy} primary onPress={() => void runAction(item, 'approve')} />
                  ) : (
                    <>
                      <ActionButton label="Resend invite" disabled={busy || !item.accountActive} primary onPress={() => void runAction(item, 'resend_invite')} />
                      {item.userId ? <ActionButton label={item.accountActive ? 'Deactivate' : 'Restore access'} disabled={busy} destructive={item.accountActive} onPress={() => confirmAccessChange(item)} /> : null}
                    </>
                  )}
                </View>
                {busy ? <View style={styles.busyRow}><ActivityIndicator size="small" color={colors.forest} /><Text style={styles.busyText}>Saving volunteer access…</Text></View> : null}
              </View>
            );
          }}
          ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>{statusFilter === 'all' ? 'No applications found' : `No ${statusFilter} applications`}</Text><Text style={styles.emptyText}>{statusFilter === 'all' ? 'New volunteer applications will appear here.' : 'Choose another filter to see more applications.'}</Text></View>}
        />
      )}
      <BottomNav active="volunteers" />
    </SafeAreaView>
  );
}

function ActionButton({ label, onPress, disabled, primary, destructive }: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean; destructive?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.actionButton, primary && styles.primaryButton, destructive && styles.dangerButton, disabled && styles.disabledButton]}>
      <Text style={[styles.actionText, primary && styles.primaryText, destructive && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  topBarWide: { paddingHorizontal: 46 },
  backButton: { minHeight: 40, justifyContent: 'center', paddingRight: 12 },
  backText: { color: colors.forest, fontSize: 14, fontWeight: '800' },
  heading: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 16 },
  headingWide: { width: '100%', maxWidth: 1250, alignSelf: 'center', paddingHorizontal: 34, paddingTop: 30, paddingBottom: 22 },
  eyebrow: { color: colors.terracotta, fontSize: 11, fontWeight: '900', letterSpacing: 1.6 },
  title: { marginTop: 6, color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -0.9 },
  subtitle: { marginTop: 7, color: colors.body, fontSize: 14, lineHeight: 21 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  loadingText: { marginTop: 12, color: colors.body, fontSize: 14, fontWeight: '600' },
  filterSection: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingBottom: 10 },
  filterRow: { gap: 8, paddingHorizontal: 18, paddingVertical: 2 },
  filterChip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 99, backgroundColor: colors.surface },
  filterChipSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  filterText: { color: colors.body, fontSize: 11, fontWeight: '700' },
  filterTextSelected: { color: colors.white },
  filterCount: { minWidth: 17, overflow: 'hidden', borderRadius: 99, paddingHorizontal: 4, paddingVertical: 1, color: colors.body, backgroundColor: colors.surfaceSoft, fontSize: 9, fontWeight: '900', textAlign: 'center' },
  filterCountSelected: { color: colors.forest, backgroundColor: colors.white },
  resultCount: { marginHorizontal: 20, marginTop: 8, color: colors.muted, fontSize: 10, fontWeight: '700' },
  list: { paddingHorizontal: 18, paddingBottom: 28, gap: 12 },
  listWide: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingHorizontal: 34, paddingBottom: 40, gap: 14 },
  columnWrapper: { gap: 14 },
  emptyList: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingBottom: 28 },
  card: { padding: 18, borderRadius: 21, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.025, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  cardWide: { flex: 1, minWidth: 0, marginBottom: 2, padding: 21 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSoft },
  avatarText: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  identity: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  email: { marginTop: 3, color: colors.body, fontSize: 12 },
  statusPill: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 6 },
  statusText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.45 },
  detail: { marginTop: 10, color: colors.body, fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 },
  actionButton: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 13, backgroundColor: colors.surface },
  primaryButton: { borderColor: colors.forest, backgroundColor: colors.forest },
  dangerButton: { borderColor: `${colors.red}55`, backgroundColor: colors.redSoft },
  disabledButton: { opacity: 0.5 },
  actionText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  primaryText: { color: colors.white },
  dangerText: { color: colors.red },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  busyText: { color: colors.body, fontSize: 11, fontWeight: '600' },
  emptyCard: { alignItems: 'center', borderRadius: 20, padding: 24, backgroundColor: colors.surface },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  emptyText: { marginTop: 8, color: colors.body, textAlign: 'center', fontSize: 13, lineHeight: 20 },
  errorBanner: { marginHorizontal: 18, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 13, padding: 13, backgroundColor: colors.redSoft },
  errorTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  errorText: { flex: 1, color: colors.red, fontSize: 12, lineHeight: 18 },
  retry: { color: colors.red, fontSize: 12, fontWeight: '900' },
});
