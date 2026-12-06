import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BrandLockup from '../../components/BrandLockup';
import StatusBadge, { statusLabel } from '../../components/StatusBadge';
import { colors } from '../../components/theme';
import { useSession, type MobileUser } from '../../lib/session';

type Report = {
  id: string;
  animalType: string;
  status: string;
  location: string;
  description: string;
  createdAt: string;
};

type ReportListResponse = { success: boolean; data: Report[]; page: { nextCursor: string | null } };
type StatusFilter = 'all' | 'new' | 'reviewing' | 'dispatched' | 'resolved' | 'dismissed' | 'duplicate';
type VolunteerCaseView = 'assigned' | 'submitted';

const filters: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All cases' },
  { key: 'new', label: 'New' },
  { key: 'reviewing', label: 'Reviewing' },
  { key: 'dispatched', label: 'Dispatched' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'dismissed', label: 'Dismissed' },
  { key: 'duplicate', label: 'Duplicate' },
];

function roleTitle(user: MobileUser | null, view: VolunteerCaseView) {
  return user?.role === 'volunteer' ? (view === 'submitted' ? 'My reports' : 'My assigned cases') : 'Rescue inbox';
}

function firstName(name?: string, email?: string) {
  const value = name?.trim() || email?.split('@')[0] || 'there';
  return value.split(/\s+/)[0];
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default function CasesScreen() {
  const router = useRouter();
  const { apiFetch, logout, status, user } = useSession();
  const [reports, setReports] = useState<Report[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [volunteerView, setVolunteerView] = useState<VolunteerCaseView>('assigned');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);

  const loadReports = useCallback(async (pullToRefresh = false, cursor: string | null = null) => {
    if (pullToRefresh) setRefreshing(true);
    else if (cursor) setLoadingMore(true);
    else setLoading(true);
    setError('');

    const requestId = cursor ? requestSequence.current : ++requestSequence.current;
    try {
      const query = new URLSearchParams({ limit: '25' });
      if (statusFilter !== 'all') query.set('status', statusFilter);
      if (user?.role === 'volunteer') query.set('view', volunteerView);
      if (cursor) query.set('cursor', cursor);
      const response = await apiFetch<ReportListResponse>(`reports?${query.toString()}`);
      if (requestId !== requestSequence.current) return;
      setReports((current) => (cursor ? [...current, ...(response.data || [])] : (response.data || [])));
      setNextCursor(response.page?.nextCursor || null);
    } catch (cause) {
      if (requestId !== requestSequence.current) return;
      setError(cause instanceof Error ? cause.message : 'Could not load rescue cases.');
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [apiFetch, statusFilter, user?.role, volunteerView]);

  useEffect(() => {
    if (status === 'signedIn') void loadReports();
    if (status === 'signedOut') router.replace('/login');
  }, [loadReports, router, status]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await logout();
    router.replace('/login');
    setSigningOut(false);
  }

  function openReport(report: Report) {
    router.push({ pathname: '/cases/[id]', params: { id: report.id } });
  }

  function renderReport({ item }: { item: Report }) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.animalType} rescue, ${statusLabel(item.status)}, ${item.location || 'location not provided'}. Open case details.`}
        onPress={() => openReport(item)}
        style={({ pressed }) => [styles.reportCard, pressed && styles.reportPressed]}
      >
        <View style={styles.reportHeading}>
          <View style={styles.animalGroup}>
            <View style={styles.animalMark}><Text style={styles.animalInitial}>✦</Text></View>
            <View style={styles.animalTextGroup}>
              <Text style={styles.animalTitle}>{item.animalType} rescue</Text>
            </View>
          </View>
          <StatusBadge status={item.status} />
        </View>
        <View style={styles.locationRow}>
          <Text style={styles.locationPin}>⌖</Text>
          <Text style={styles.location} numberOfLines={1}>{item.location || 'Location not provided'}</Text>
        </View>
        <Text style={styles.description} numberOfLines={2}>{item.description || 'No description provided.'}</Text>
        <View style={styles.cardAction}>
          <Text style={styles.reportDate}>Reported {dateLabel(item.createdAt)}</Text>
          <View style={styles.openCaseAction}>
            <Text style={styles.cardActionText}>Open case</Text>
            <Text style={styles.cardArrow}>›</Text>
          </View>
        </View>
      </Pressable>
    );
  }

  const greeting = user?.role === 'volunteer'
    ? volunteerView === 'submitted' ? 'Reports you submitted to the LAHIT team.' : 'Rescue cases currently assigned to you.'
    : `Welcome, ${firstName(user?.name, user?.email)}. Review the latest rescue reports.`;

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.topBar}>
        <BrandLockup compact />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          disabled={signingOut}
          onPress={() => void signOut()}
          style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutPressed, signingOut && styles.signOutDisabled]}
        >
          {signingOut ? <ActivityIndicator size="small" color={colors.forest} /> : <Text style={styles.signOutText}>Sign out</Text>}
        </Pressable>
      </View>

      <View style={styles.heading}>
        <View style={styles.rolePill}>
          <View style={styles.onlineDot} />
          <Text style={styles.roleLabel}>{user?.role === 'volunteer' ? 'VOLUNTEER SPACE' : 'ADMIN SPACE'}</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>{roleTitle(user, volunteerView)}</Text>
        <Text style={styles.greeting}>{greeting}</Text>
        <View style={styles.headingActions}>
          {user?.role === 'volunteer' || user?.role === 'admin' ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/report')} style={({ pressed }) => [styles.reportCta, pressed && styles.reportCtaPressed]}>
              <Text style={styles.reportCtaPlus}>＋</Text>
              <Text style={styles.reportCtaText}>Report a rescue</Text>
            </Pressable>
          ) : null}
          {user?.role === 'admin' || user?.capabilities.includes('volunteers:manage') ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/volunteers')} style={({ pressed }) => [styles.volunteerCta, pressed && styles.volunteerCtaPressed]}>
              <Text style={styles.volunteerCtaText}>Volunteers</Text>
              <Text style={styles.volunteerCtaArrow}>›</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.filterSection}>
        {user?.role === 'volunteer' ? (
          <View style={styles.viewToggle}>
            {(['assigned', 'submitted'] as VolunteerCaseView[]).map((view) => {
              const selected = volunteerView === view;
              return (
                <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setVolunteerView(view)} style={[styles.viewOption, selected && styles.viewOptionSelected]}>
                  <Text style={[styles.viewOptionText, selected && styles.viewOptionTextSelected]}>{view === 'assigned' ? 'Assigned to me' : 'My reports'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map((filter) => {
            const selected = filter.key === statusFilter;
            return (
              <Pressable
                key={filter.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setStatusFilter(filter.key)}
                style={[styles.filterChip, selected && styles.filterChipSelected]}
              >
                <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{filter.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.forest} />
          <Text style={styles.loadingText}>Loading your cases…</Text>
        </View>
      ) : error ? (
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <View style={styles.stateIcon}><Text style={styles.stateIconText}>!</Text></View>
            <Text style={styles.stateTitle}>Cases didn’t load</Text>
            <Text style={styles.stateBody}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void loadReports()} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          contentContainerStyle={reports.length ? styles.listContent : styles.emptyContent}
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderReport}
          onEndReached={() => {
            if (nextCursor && !loadingMore) void loadReports(false, nextCursor);
          }}
          onEndReachedThreshold={0.35}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadReports(true)} tintColor={colors.forest} colors={[colors.forest]} />}
          ListHeaderComponent={(
            <View style={styles.listHeading}>
              <Text style={styles.listCount}>{reports.length} {reports.length === 1 ? 'case' : 'cases'} shown</Text>
              <Text style={styles.listHint}>Pull down to refresh</Text>
            </View>
          )}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.listFooter} color={colors.forest} /> : undefined}
          ListEmptyComponent={(
            <View style={styles.emptyCard}>
              <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>✓</Text></View>
              <Text style={styles.emptyTitle}>
                {statusFilter !== 'all'
                  ? `No ${statusLabel(statusFilter).toLowerCase()} cases`
                  : user?.role === 'volunteer' ? volunteerView === 'submitted' ? 'No reports submitted' : 'You’re all caught up' : 'No rescue reports yet'}
              </Text>
              <Text style={styles.emptyBody}>
                {statusFilter === 'all'
                  ? user?.role === 'volunteer' ? volunteerView === 'submitted' ? 'Reports you submit to LAHIT will appear here.' : 'New cases assigned to you will appear here.' : 'New rescue reports will appear here.'
                  : 'Try another status filter to see more cases.'}
              </Text>
              {statusFilter !== 'all' ? (
                <Pressable accessibilityRole="button" onPress={() => setStatusFilter('all')} style={styles.clearFilterButton}>
                  <Text style={styles.clearFilterText}>Show all cases</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  signOutButton: { minWidth: 78, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.surface },
  signOutPressed: { backgroundColor: colors.surfaceSoft },
  signOutDisabled: { opacity: 0.65 },
  signOutText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  heading: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 },
  rolePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99, backgroundColor: '#e9eee7' },
  onlineDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: colors.forest },
  roleLabel: { color: colors.forest, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { marginTop: 8, color: colors.ink, fontSize: 27, fontWeight: '900', letterSpacing: -0.8 },
  greeting: { marginTop: 4, color: colors.body, fontSize: 13, lineHeight: 19 },
  headingActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  reportCta: { minHeight: 44, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.forest },
  reportCtaPressed: { opacity: 0.86 },
  reportCtaPlus: { color: colors.white, fontSize: 18, fontWeight: '700' },
  reportCtaText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  volunteerCta: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.surface },
  volunteerCtaPressed: { backgroundColor: colors.surfaceSoft },
  volunteerCtaText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  volunteerCtaArrow: { marginLeft: 10, color: colors.forest, fontSize: 20, lineHeight: 22 },
  filterSection: { paddingBottom: 12 },
  viewToggle: { flexDirection: 'row', alignSelf: 'flex-start', marginHorizontal: 20, marginBottom: 15, padding: 4, borderRadius: 14, backgroundColor: colors.surfaceSoft },
  viewOption: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 10 },
  viewOptionSelected: { backgroundColor: colors.surface },
  viewOptionText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  viewOptionTextSelected: { color: colors.forest },
  filterRow: { gap: 8, paddingHorizontal: 20, paddingVertical: 2 },
  filterChip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: colors.border, borderRadius: 99, backgroundColor: colors.surface },
  filterChipSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  filterText: { color: colors.body, fontSize: 11, fontWeight: '700' },
  filterTextSelected: { color: colors.white },
  listContent: { paddingHorizontal: 18, paddingTop: 7, paddingBottom: 26 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 7, paddingBottom: 26 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9, paddingHorizontal: 2 },
  listCount: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  listHint: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  listFooter: { paddingVertical: 18 },
  reportCard: { marginBottom: 10, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 18, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.035, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  reportPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  reportHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  animalGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  animalMark: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surfaceSoft },
  animalInitial: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  animalTextGroup: { flex: 1 },
  animalTitle: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  reportDate: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 13 },
  locationPin: { color: colors.terracotta, fontSize: 15, fontWeight: '900' },
  location: { flex: 1, color: colors.ink, fontSize: 12, fontWeight: '800' },
  description: { marginTop: 6, color: colors.body, fontSize: 12, lineHeight: 18 },
  cardAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  openCaseAction: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cardActionText: { color: colors.forest, fontSize: 11, fontWeight: '900' },
  cardArrow: { marginTop: -1, color: colors.forest, fontSize: 19, lineHeight: 19 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 26 },
  loadingText: { color: colors.body, fontSize: 13, fontWeight: '600' },
  stateWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  stateCard: { alignItems: 'center', padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  stateIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.redSoft },
  stateIconText: { color: colors.red, fontSize: 20, fontWeight: '900' },
  stateTitle: { marginTop: 14, color: colors.ink, fontSize: 18, fontWeight: '900' },
  stateBody: { marginTop: 7, color: colors.body, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  retryButton: { minHeight: 44, justifyContent: 'center', marginTop: 18, paddingHorizontal: 20, borderRadius: 13, backgroundColor: colors.forest },
  retryText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  emptyCard: { alignItems: 'center', marginTop: 14, paddingHorizontal: 22, paddingVertical: 30, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  emptyMark: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.surfaceSoft },
  emptyMarkText: { color: colors.forest, fontSize: 20, fontWeight: '900' },
  emptyTitle: { marginTop: 14, color: colors.ink, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyBody: { maxWidth: 260, marginTop: 7, color: colors.body, fontSize: 12, lineHeight: 19, textAlign: 'center' },
  clearFilterButton: { minHeight: 40, justifyContent: 'center', marginTop: 15, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.forest },
  clearFilterText: { color: colors.white, fontSize: 11, fontWeight: '900' },
});
