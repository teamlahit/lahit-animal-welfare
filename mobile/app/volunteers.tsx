import { friendlyError } from '../lib/friendly-error';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { WorkspaceBody } from '../components/WorkspaceTabs';
import SegmentedFilter from '../components/SegmentedFilter';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { workspace, useValley, useScreenStyles, type, type Palette } from '../components/theme';
import { confirmAction } from '../lib/confirmAction';
import { canKeepCachedRead } from '../lib/api';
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

type ApplicationsResponse = { success: boolean; data: Application[]; page?: { nextCursor: string | null } };
type VolunteerGroup = 'review' | 'approved' | 'rejected';
type AccessFilter = 'all' | 'active' | 'deactivated';
type VolunteerAction = 'approve' | 'reject' | 'resend_invite' | 'deactivate' | 'restore';

const volunteerGroups: Array<{ key: VolunteerGroup; label: string; empty: string }> = [
  { key: 'review', label: 'Review', empty: 'No applications to review' },
  { key: 'approved', label: 'Approved', empty: 'No approved volunteers' },
  { key: 'rejected', label: 'Rejected', empty: 'No rejected applications' },
];
const accessFilters: Array<{ key: AccessFilter; label: string }> = [
  { key: 'all', label: 'All approved' },
  { key: 'active', label: 'Active' },
  { key: 'deactivated', label: 'Deactivated' },
];

function statusColor(status: Application['status'], colors: Palette) {
  if (status === 'approved') return colors.forest;
  if (status === 'rejected') return colors.red;
  if (status === 'contacted') return colors.blue;
  return colors.amber;
}

export default function VolunteersScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const { width } = useWindowDimensions();
  const isWide = width >= 1000;
  const router = useRouter();
  const { apiFetch, readCache, status, user } = useSession();
  const [applications, setApplications] = useState<Application[]>(() => readCache.peek<Application[]>('volunteers?view=applications&limit=100') || []);
  const [loading, setLoading] = useState(() => readCache.peek('volunteers?view=applications&limit=100') === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [group, setGroup] = useState<VolunteerGroup>('review');
  const [accessFilter, setAccessFilter] = useState<AccessFilter>('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadId = useRef(0);
  const canManage = user?.role === 'admin' || user?.capabilities.includes('volunteers:manage');
  const groups = {
    review: applications.filter(({ status }) => status === 'pending' || status === 'contacted'),
    approved: applications.filter(({ status }) => status === 'approved'),
    rejected: applications.filter(({ status }) => status === 'rejected'),
  };
  const visibleApplications = group === 'approved' && accessFilter !== 'all'
    ? groups.approved.filter(({ userId, accountActive }) => userId && accountActive === (accessFilter === 'active'))
    : groups[group];
  const selectedGroup = volunteerGroups.find(({ key }) => key === group);

  const loadApplications = useCallback(async (pullToRefresh = false) => {
    const requestId = ++loadId.current;
    const path = 'volunteers?view=applications&limit=100';
    const cached = readCache.peek<Application[]>(path);
    if (pullToRefresh) setRefreshing(true);
    else setLoading(!cached);
    if (cached) setApplications(cached);
    setError('');
    try {
      const applications = await readCache.load(path, pullToRefresh ? 0 : 30000, async () => {
        const results = new Map<string, Application>();
        const seenCursors = new Set<string>();
        let cursor: string | null = null;
        do {
          const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
          const result: ApplicationsResponse = await apiFetch<ApplicationsResponse>(path + query);
          if (!result.success || !Array.isArray(result.data)) throw new Error('Could not load volunteer applications.');
          for (const application of result.data) results.set(application._id, application);
          cursor = result.page?.nextCursor ?? null;
          if (cursor && seenCursors.has(cursor)) throw new Error('Could not load all volunteer applications.');
          if (cursor) seenCursors.add(cursor);
        } while (cursor);
        return [...results.values()];
      });
      if (requestId === loadId.current) setApplications(applications);
    } catch (cause) {
      if (requestId === loadId.current && (!cached || !canKeepCachedRead(cause))) {
        setError(friendlyError(cause, 'Could not load volunteer applications.'));
      }
    } finally {
      if (requestId === loadId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [apiFetch, readCache]);

  useFocusEffect(useCallback(() => {
    if (status === 'signedOut') router.replace('/login');
    if (status === 'signedIn' && canManage) void loadApplications();
    return () => { loadId.current += 1; };
  }, [canManage, loadApplications, router, status]));

  async function runAction(application: Application, action: VolunteerAction) {
    setBusyId(application._id);
    setError('');
    setNotice('');
    try {
      const result = await apiFetch<{ success: boolean; data: { mailSent?: boolean } }>(
        `volunteers/${application._id}/actions`,
        { method: 'POST', body: JSON.stringify({ action, ...(action === 'approve' ? { expectedStatus: application.status } : {}) }) },
      );
      if (!result.success) throw new Error('The volunteer action failed.');
      if (action === 'approve' || action === 'resend_invite') {
        setNotice(result.data?.mailSent
          ? `Invitation sent to ${application.email}.`
          : 'The invite was created. Email delivery is unavailable.');
      } else if (action === 'reject') {
        setNotice(`${application.name} moved to Rejected.`);
      } else {
        setNotice(action === 'deactivate' ? `Access deactivated for ${application.name}.` : `Access restored for ${application.name}.`);
      }
      await loadApplications(true);
    } catch (cause) {
      setError(friendlyError(cause, 'The volunteer action failed.'));
    } finally {
      setBusyId(null);
    }
  }

  function confirmRejection(application: Application) {
    confirmAction(
      'Reject application?',
      `${application.name} will move to Rejected without an invitation.`,
      'Reject application',
      () => void runAction(application, 'reject'),
      true,
    );
  }

  function confirmAccessChange(application: Application) {
    const action = application.accountActive ? 'deactivate' : 'restore';
    confirmAction(
      application.accountActive ? 'Deactivate account?' : 'Restore account?',
      application.accountActive
        ? `${application.name} will be signed out and unable to use the app.`
        : `${application.name} will be able to sign in again.`,
      application.accountActive ? 'Deactivate' : 'Restore',
      () => void runAction(application, action),
      application.accountActive,
    );
  }

  if (status !== 'signedIn' || !canManage) {
    return (
      <SafeAreaView style={styles.page}>
        {status === 'signedIn' ? (
          <>
            <WorkspaceHeader title="Volunteers" backLabel="Back to cases" onBack={() => router.replace('/cases')} />
            <View style={styles.center}><Text style={styles.errorTitle}>Access unavailable</Text><Text style={styles.errorText}>This account cannot manage volunteers.</Text></View>
          </>
        ) : <View style={styles.center}><ActivityIndicator color={colors.forest} /></View>}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={[]} style={styles.page}>
      <WorkspaceBody route="/volunteers">
        {error ? <View accessibilityRole="alert" style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void loadApplications(true)}><Text style={styles.retry}>Retry</Text></Pressable></View> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        <View style={styles.filterSection}>
          <SegmentedFilter
            label="Application status"
            options={volunteerGroups.map((filter) => ({ ...filter, count: loading ? undefined : groups[filter.key].length }))}
            value={group}
            onChange={setGroup}
          />
          {group === 'approved' ? (
            <SegmentedFilter label="Account access" options={accessFilters} value={accessFilter} onChange={setAccessFilter} />
          ) : null}
          {!loading ? <Text style={styles.resultCount}>{visibleApplications.length} {visibleApplications.length === 1 ? 'application' : 'applications'}</Text> : null}
        </View>
        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={colors.forest} /><Text style={styles.loadingText}>Loading applications…</Text></View>
        ) : (
          <FlatList
            key={`${isWide ? 'grid' : 'list'}-${group}-${group === 'approved' ? accessFilter : 'all'}`}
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
                    <View style={styles.avatar}><Text style={styles.avatarText}>{(item.name?.trim() || 'Volunteer').charAt(0).toUpperCase()}</Text></View>
                    <View style={styles.identity}>
                      <Text style={styles.name}>{item.name?.trim() || 'Volunteer'}</Text>
                      <Text style={styles.email}>{item.email}</Text>
                    </View>
                  </View>
                  <View style={styles.badges}>
                    <View style={[styles.statusPill, { backgroundColor: `${statusColor(item.status, colors)}16` }]}><Text style={[styles.statusText, { color: statusColor(item.status, colors) }]}>{item.status === 'pending' ? 'Awaiting review' : item.status === 'contacted' ? 'Contacted' : item.status === 'approved' ? 'Approved' : 'Rejected'}</Text></View>
                    {item.status === 'approved' ? (
                      <View style={[styles.statusPill, item.accountActive ? styles.activePill : styles.inactivePill]}>
                        <Text style={[styles.statusText, item.accountActive ? styles.activeText : styles.inactiveText]}>
                          {item.userId ? (item.accountActive ? 'Active account' : 'Deactivated') : 'Account setup needed'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {item.phone ? <Text style={styles.detail}>Phone  ·  {item.phone}</Text> : null}
                  {item.location ? <Text style={styles.detail}>Location  ·  {item.location}</Text> : null}
                  {Array.isArray(item.interest) && item.interest.length ? <Text style={styles.detail}>Interested in  ·  {item.interest.join(', ')}</Text> : null}
                  <View style={styles.actions}>
                    {item.status !== 'approved' ? (
                      <>
                        <ActionButton label="Approve & invite" disabled={busyId !== null} primary onPress={() => {
                          if (item.status === 'rejected') {
                            confirmAction('Approve rejected application?', `Send a volunteer invitation to ${item.name}.`, 'Approve & invite', () => void runAction(item, 'approve'));
                          } else {
                            void runAction(item, 'approve');
                          }
                        }} />
                        {item.status !== 'rejected' ? <ActionButton label="Reject" disabled={busyId !== null} destructive onPress={() => confirmRejection(item)} /> : null}
                      </>
                    ) : (
                      <>
                        {item.accountActive ? <ActionButton label="Resend invite" disabled={busyId !== null} primary onPress={() => void runAction(item, 'resend_invite')} /> : null}
                        {item.userId ? <ActionButton label={item.accountActive ? 'Deactivate access' : 'Restore access'} disabled={busyId !== null} destructive={item.accountActive} onPress={() => confirmAccessChange(item)} /> : (
                          <ActionButton label="Set up account" disabled={busyId !== null} primary onPress={() => void runAction(item, 'approve')} />
                        )}
                      </>
                    )}
                  </View>
                  {busy ? <View style={styles.busyRow}><ActivityIndicator size="small" color={colors.forest} /><Text style={styles.busyText}>Saving changes…</Text></View> : null}
                </View>
              );
            }}
            ListEmptyComponent={<View style={styles.emptyCard}><Text style={styles.emptyTitle}>{group === 'approved' && accessFilter !== 'all' ? `No ${accessFilter} accounts` : selectedGroup?.empty}</Text></View>}
          />
        )}
      </WorkspaceBody>
    </SafeAreaView>
  );
}

function ActionButton({ label, onPress, disabled, primary, destructive }: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean; destructive?: boolean }) {
  const styles = useScreenStyles(makeStyles);
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.actionButton, primary && styles.primaryButton, destructive && styles.dangerButton, disabled && styles.disabledButton]}>
      <Text style={[styles.actionText, primary && styles.primaryText, destructive && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  loadingText: { marginTop: 12, color: colors.body, fontSize: 14, fontWeight: '600' },
  filterSection: { width: '100%', maxWidth: 1300, alignSelf: 'center', gap: 8, paddingHorizontal: workspace.gutter, paddingTop: 14, paddingBottom: 10 },
  resultCount: { marginHorizontal: 2, color: colors.muted, fontSize: 12, fontWeight: '700' },
  list: { paddingHorizontal: workspace.gutter, paddingBottom: 28, gap: 12 },
  listWide: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingHorizontal: 34, paddingBottom: 40, gap: 14 },
  columnWrapper: { gap: 14 },
  emptyList: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 28 },
  card: { padding: 18, borderRadius: workspace.cardRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.025, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  cardWide: { flex: 1, minWidth: 0, marginBottom: 2, padding: 21 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSoft },
  avatarText: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  identity: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  email: { marginTop: 3, color: colors.body, fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  statusPill: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 6 },
  statusText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.45 },
  activeText: { color: colors.forest },
  activePill: { backgroundColor: colors.surfaceSoft },
  inactiveText: { color: colors.terracotta },
  inactivePill: { backgroundColor: colors.amberSoft },
  detail: { marginTop: 10, color: colors.body, fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 },
  actionButton: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 13, backgroundColor: colors.surface },
  primaryButton: { borderColor: colors.forest, backgroundColor: colors.button },
  dangerButton: { borderColor: `${colors.red}55`, backgroundColor: colors.redSoft },
  disabledButton: { opacity: 0.5 },
  actionText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  primaryText: { color: colors.white },
  dangerText: { color: colors.red },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  busyText: { color: colors.body, fontSize: 11, fontWeight: '600' },
  emptyCard: { alignItems: 'center', borderRadius: 20, padding: 24, backgroundColor: colors.surface },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  errorBanner: { marginHorizontal: 18, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 13, padding: 13, backgroundColor: colors.redSoft },
  notice: { marginHorizontal: workspace.gutter, marginBottom: 10, padding: 13, borderRadius: 13, backgroundColor: colors.surfaceSoft, color: colors.forest, fontSize: 12, lineHeight: 18 },
  errorTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  errorText: { flex: 1, color: colors.red, fontSize: 12, lineHeight: 18 },
  retry: { color: colors.red, fontSize: 12, fontWeight: '900' },
});
