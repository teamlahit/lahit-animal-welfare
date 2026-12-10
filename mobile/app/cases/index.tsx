import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import BottomNav from '../../components/BottomNav';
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
type StatusFilter = 'all' | 'open' | 'closed';
type VolunteerCaseView = 'open' | 'submitted';

const filters: Array<{ key: StatusFilter; label: string }> = [
  { key: 'open', label: 'Open cases' },
  { key: 'closed', label: 'Closed cases' },
  { key: 'all', label: 'All cases' },
];

function roleTitle(user: MobileUser | null, view: VolunteerCaseView) {
  return user?.role === 'volunteer' ? (view === 'submitted' ? 'My reports' : 'Open cases') : 'Rescue inbox';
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
  const { width } = useWindowDimensions();
  const isWide = width >= 1000;
  const router = useRouter();
  const { apiFetch, status, user } = useSession();
  const [reports, setReports] = useState<Report[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [volunteerView, setVolunteerView] = useState<VolunteerCaseView>('open');
  const [filterOpen, setFilterOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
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

  function openReport(report: Report) {
    router.push({ pathname: '/cases/[id]', params: { id: report.id } });
  }

  function renderReport({ item }: { item: Report }) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.animalType} rescue, ${statusLabel(item.status)}, ${item.location || 'location not provided'}. Open case details.`}
        onPress={() => openReport(item)}
        style={({ pressed }) => [styles.reportCard, isWide && styles.reportCardWide, pressed && styles.reportPressed]}
      >
        <View style={styles.reportHeading}>
          <View style={styles.animalGroup}>
            <View style={styles.animalMark}><Text style={styles.animalInitial}>{item.animalType?.trim().charAt(0).toUpperCase() || 'R'}</Text></View>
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
    ? volunteerView === 'submitted' ? 'Reports you’ve sent to the LAHIT team.' : 'Choose an open rescue and help where you can.'
    : `Welcome, ${firstName(user?.name, user?.email)}. Review open rescue reports.`;

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.topBar}>
        <View style={[styles.topBarContent, isWide && styles.topBarContentWide]}>
          <BrandLockup compact />
        </View>
      </View>

      <View style={[styles.heading, isWide && styles.headingWide]}>
        <View style={styles.headingCopy}>
          <View style={[styles.rolePill, isWide && styles.rolePillWide]}>
            <View style={[styles.onlineDot, isWide && styles.onlineDotWide]} />
            <Text style={[styles.roleLabel, isWide && styles.roleLabelWide]}>{user?.role === 'volunteer' ? 'VOLUNTEER SPACE' : 'ADMIN SPACE'}</Text>
          </View>
          <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>{roleTitle(user, volunteerView)}</Text>
          <Text style={[styles.greeting, isWide && styles.greetingWide]}>{greeting}</Text>
        </View>
        <View style={[styles.headingActions, isWide && styles.headingActionsWide]}>
          {user?.role === 'volunteer' || user?.role === 'admin' ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/report')} style={({ pressed }) => [styles.reportCta, isWide && styles.reportCtaWide, pressed && styles.reportCtaPressed]}>
              <Text style={[styles.reportCtaPlus, isWide && styles.reportCtaPlusWide]}>＋</Text>
              <Text style={[styles.reportCtaText, isWide && styles.reportCtaTextWide]}>Report a rescue</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={[styles.filterSection, isWide && styles.filterSectionWide]}>
        {user?.role === 'volunteer' ? (
          <View style={[styles.viewToggle, isWide && styles.viewToggleWide]}>
            {(['open', 'submitted'] as VolunteerCaseView[]).map((view) => {
              const selected = volunteerView === view;
              return (
                <Pressable key={view} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setVolunteerView(view)} style={[styles.viewOption, selected && styles.viewOptionSelected]}>
                  <Text style={[styles.viewOptionText, selected && styles.viewOptionTextSelected]}>{view === 'open' ? 'Open cases' : 'My reports'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View style={[styles.statusFilterWrap, isWide && styles.statusFilterWrapWide]}>
          <Text style={styles.statusFilterLabel}>FILTER CASES</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Filter cases: ${filters.find((filter) => filter.key === statusFilter)?.label || 'All cases'}`}
            accessibilityState={{ expanded: filterOpen }}
            onPress={() => setFilterOpen((open) => !open)}
            style={({ pressed }) => [styles.statusSelect, pressed && styles.statusSelectPressed]}
          >
            <Text style={styles.statusSelectText}>{filters.find((filter) => filter.key === statusFilter)?.label || 'All cases'}</Text>
            <Text style={styles.statusSelectArrow}>{filterOpen ? '⌃' : '⌄'}</Text>
          </Pressable>
          {filterOpen ? (
            <View style={styles.filterMenu}>
              {filters.map((filter) => {
                const selected = filter.key === statusFilter;
                return (
                  <Pressable
                    key={filter.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => { setStatusFilter(filter.key); setFilterOpen(false); }}
                    style={[styles.filterMenuItem, selected && styles.filterMenuItemSelected]}
                  >
                    <Text style={[styles.filterMenuText, selected && styles.filterMenuTextSelected]}>{filter.label}</Text>
                    {selected ? <Text style={styles.filterMenuCheck}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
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
          key={isWide ? 'cases-grid' : 'cases-list'}
          contentContainerStyle={[reports.length ? styles.listContent : styles.emptyContent, isWide && styles.listContentWide]}
          data={reports}
          numColumns={isWide ? 2 : 1}
          columnWrapperStyle={isWide ? styles.columnWrapper : undefined}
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
                  ? user?.role === 'volunteer' ? volunteerView === 'submitted' ? 'Reports you submit to LAHIT will appear here.' : 'There are no open rescue cases right now.' : 'New rescue reports will appear here.'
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

      <BottomNav active="cases" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 66, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  topBarContent: { width: '100%', minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  topBarContentWide: { maxWidth: 1300, alignSelf: 'center', paddingHorizontal: 38 },
  heading: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 },
  headingWide: { width: '100%', maxWidth: 1240, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 24, marginTop: 26, marginBottom: 20, paddingHorizontal: 30, paddingTop: 27, paddingBottom: 27, borderRadius: 24, backgroundColor: colors.forestDeep },
  headingCopy: { flex: 1, minWidth: 0 },
  rolePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99, backgroundColor: '#e9eee7' },
  rolePillWide: { backgroundColor: '#285641' },
  onlineDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: colors.forest },
  onlineDotWide: { backgroundColor: '#a8d5ae' },
  roleLabelWide: { color: '#dce9df' },
  roleLabel: { color: colors.forest, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { marginTop: 8, color: colors.ink, fontSize: 27, fontWeight: '900', letterSpacing: -0.8 },
  titleWide: { color: colors.white, fontSize: 34, letterSpacing: -1.2 },
  greeting: { marginTop: 4, color: colors.body, fontSize: 13, lineHeight: 19 },
  greetingWide: { color: '#d1dfd5', fontSize: 14, lineHeight: 21 },
  headingActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  headingActionsWide: { justifyContent: 'flex-end', marginTop: 0 },
  reportCta: { minHeight: 44, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.forest },
  reportCtaWide: { flex: 0, minWidth: 160, minHeight: 48, backgroundColor: colors.white },
  reportCtaPressed: { opacity: 0.86 },
  reportCtaPlus: { color: colors.white, fontSize: 18, fontWeight: '700' },
  reportCtaPlusWide: { color: colors.forest },
  reportCtaText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  reportCtaTextWide: { color: colors.forest },
  filterSection: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingBottom: 12 },
  filterSectionWide: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, paddingHorizontal: 38 },
  viewToggle: { flexDirection: 'row', alignSelf: 'flex-start', marginHorizontal: 20, marginBottom: 15, padding: 4, borderRadius: 14, backgroundColor: colors.surfaceSoft },
  viewToggleWide: { marginHorizontal: 0, marginBottom: 0 },
  viewOption: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10 },
  viewOptionSelected: { backgroundColor: colors.surface },
  viewOptionText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  viewOptionTextSelected: { color: colors.forest },
  statusFilterWrap: { marginHorizontal: 20 },
  statusFilterWrapWide: { width: 270, marginHorizontal: 0 },
  statusFilterLabel: { marginBottom: 6, color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  statusSelect: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface },
  statusSelectPressed: { backgroundColor: colors.surfaceSoft },
  statusSelectText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  statusSelectArrow: { color: colors.forest, fontSize: 20, lineHeight: 22 },
  filterMenu: { marginTop: 7, padding: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  filterMenuItem: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 11 },
  filterMenuItemSelected: { backgroundColor: colors.surfaceSoft },
  filterMenuText: { color: colors.body, fontSize: 12, fontWeight: '700' },
  filterMenuTextSelected: { color: colors.forest, fontWeight: '900' },
  filterMenuCheck: { color: colors.forest, fontSize: 15, fontWeight: '900' },
  listContent: { paddingHorizontal: 18, paddingTop: 7, paddingBottom: 26 },
  listContentWide: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingHorizontal: 38, paddingTop: 8, paddingBottom: 36 },
  columnWrapper: { gap: 14 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 7, paddingBottom: 26 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9, paddingHorizontal: 2 },
  listCount: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  listHint: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  listFooter: { paddingVertical: 18 },
  reportCard: { marginBottom: 10, padding: 17, borderWidth: 1, borderColor: colors.border, borderRadius: 20, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.035, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  reportCardWide: { flex: 1, minWidth: 0, minHeight: 190, marginBottom: 14, padding: 20, borderRadius: 22 },
  reportPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  reportHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  animalGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  animalMark: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#e8f0e9' },
  animalInitial: { color: colors.forest, fontSize: 17, fontWeight: '900' },
  animalTextGroup: { flex: 1 },
  animalTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  reportDate: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 13 },
  locationPin: { color: colors.terracotta, fontSize: 15, fontWeight: '900' },
  location: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '800' },
  description: { marginTop: 9, color: colors.body, fontSize: 13, lineHeight: 20 },
  cardAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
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
