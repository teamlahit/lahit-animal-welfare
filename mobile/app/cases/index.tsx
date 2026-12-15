import { friendlyError } from '../../lib/friendly-error';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { WorkspaceBody } from '../../components/WorkspaceTabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import SegmentedFilter from '../../components/SegmentedFilter';
import StatusBadge, { statusLabel } from '../../components/StatusBadge';
import { workspace, useValley, useScreenStyles, type, type Palette } from '../../components/theme';
import { canKeepCachedRead } from '../../lib/api';
import { caseFreshMs, reportsPath, type CaseStatus, type CaseView } from '../../lib/workspace-reads';
import { useSession } from '../../lib/session';

type Report = {
  id: string;
  animalType: string;
  evidenceImages?: { url: string }[];
  status: string;
  location: string;
  description: string;
  createdAt: string;
};

type ReportListResponse = { success: boolean; data: Report[]; page: { nextCursor: string | null } };


const filters: Array<{ key: CaseStatus; label: string }> = [
  { key: 'open', label: 'Open' },
  { key: 'closed', label: 'Closed' },
  { key: 'all', label: 'All' },
];
const volunteerViews: Array<{ key: CaseView; label: string }> = [
  { key: 'open', label: 'Open cases' },
  { key: 'submitted', label: 'My reports' },
];

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default function CasesScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const { width } = useWindowDimensions();
  const isWide = width >= 1000;
  const router = useRouter();
  const { apiFetch, readCache, status, user } = useSession();
  const [reports, setReports] = useState<Report[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setCaseStatus] = useState<CaseStatus>('open');
  const [volunteerView, setVolunteerView] = useState<CaseView>('open');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const paging = useRef<number | null>(null);
  const canReport = user?.role === 'admin' || user?.role === 'editor' || user?.role === 'volunteer';
  const showCaseStatus = user?.role !== 'volunteer' || volunteerView === 'submitted';

  const loadReports = useCallback(async (pullToRefresh = false, cursor: string | null = null) => {
    const path = reportsPath(statusFilter, user?.role === 'volunteer' ? volunteerView : undefined, cursor);
    const requestId = cursor ? requestSequence.current : ++requestSequence.current;
    if (cursor && paging.current === requestId) return;
    if (cursor) paging.current = requestId;
    const cached = readCache.peek<ReportListResponse>(path);
    if (!cursor) setNextCursor(null);
    if (pullToRefresh) setRefreshing(true);
    else if (cursor) setLoadingMore(true);
    else setLoading(!cached);
    if (cached && !cursor) {
      setReports(cached.data || []);
      setNextCursor(cached.page?.nextCursor || null);
    }
    setError('');

    try {
      const response = await readCache.load(path, pullToRefresh ? 0 : caseFreshMs, () => apiFetch<ReportListResponse>(path));
      if (requestId !== requestSequence.current) return;
      setReports((current) => (cursor ? [...current, ...(response.data || [])] : (response.data || [])));
      setNextCursor(response.page?.nextCursor || null);
    } catch (cause) {
      if (requestId !== requestSequence.current || (cached && canKeepCachedRead(cause))) return;
      setError(friendlyError(cause, 'Could not load rescue cases.'));
    } finally {
      if (cursor && paging.current === requestId) paging.current = null;
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [apiFetch, readCache, statusFilter, user?.role, volunteerView]);

  useFocusEffect(useCallback(() => {
    if (status === 'signedIn') void loadReports();
    if (status === 'signedOut') router.replace('/login');
    return () => { requestSequence.current += 1; };
  }, [loadReports, router, status]));

  function showCached(filter: CaseStatus, view = volunteerView) {
    requestSequence.current += 1;
    const cached = readCache.peek<ReportListResponse>(reportsPath(filter, user?.role === 'volunteer' ? view : undefined));
    setReports(cached?.data ?? []);
    setNextCursor(null);
    setLoading(!cached);
    setLoadingMore(false);
    setRefreshing(false);
    setError('');
  }

  function selectStatus(filter: CaseStatus) {
    if (filter === statusFilter) return;
    showCached(filter);
    setCaseStatus(filter);
  }

  function selectVolunteerView(view: CaseView) {
    if (view === volunteerView) return;
    showCached(view === 'open' ? 'open' : 'all', view);
    setVolunteerView(view);
    setCaseStatus(view === 'open' ? 'open' : 'all');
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
        style={({ pressed }) => [styles.reportCard, isWide && styles.reportCardWide, pressed && styles.reportPressed]}
      >
        <View style={styles.thumbnail}>
          <Ionicons name="paw-outline" color={colors.forest} size={28} />
          {item.evidenceImages?.[0]?.url && <Image source={{ uri: item.evidenceImages[0].url }} style={styles.photo} />}
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.reportHeading}>
            <Text style={styles.animalTitle}>{item.animalType || 'Animal'} rescue</Text>
            <StatusBadge status={item.status} />
          </View>
          <Text style={styles.location} numberOfLines={1}><Ionicons name="location-outline" size={14} /> {item.location || 'Location not provided'}</Text>
          <Text style={styles.description} numberOfLines={2}>{item.description || 'No description provided.'}</Text>
          <View style={styles.cardAction}>
            <Text style={styles.reportDate}>Reported {dateLabel(item.createdAt)}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.ink} />
      </Pressable>
    );
  }

  return (
    <SafeAreaView edges={[]} style={styles.page}>
      <WorkspaceBody route="/cases">
        <View style={styles.paper}>
        <View style={[styles.filterSection, isWide && styles.filterSectionWide]}>
          {user?.role === 'volunteer' ? (
            <SegmentedFilter label="Rescue views" options={volunteerViews} value={volunteerView} onChange={selectVolunteerView} />
          ) : null}
          {showCaseStatus ? (
            <SegmentedFilter label="Case status" options={filters} value={statusFilter} onChange={selectStatus} />
          ) : null}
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
                <Pressable accessibilityRole="button" onPress={() => void loadReports(true)} disabled={refreshing} style={styles.refreshButton}>
                  <Text style={styles.refreshLabel}>{refreshing ? 'Refreshing…' : 'Refresh'}</Text>
                </Pressable>
              </View>
            )}
            ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.listFooter} color={colors.forest} /> : undefined}
            ListEmptyComponent={(
              <View style={styles.emptyCard}>
                <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>✓</Text></View>
                <Text style={styles.emptyTitle}>
                  {showCaseStatus && statusFilter !== 'all'
                    ? `No ${statusLabel(statusFilter).toLowerCase()} cases`
                    : user?.role === 'volunteer' ? volunteerView === 'submitted' ? 'No reports submitted' : 'You’re all caught up' : 'No rescue reports yet'}
                </Text>
                <Text style={styles.emptyBody}>
                  {!showCaseStatus || statusFilter === 'all'
                    ? user?.role === 'volunteer' ? volunteerView === 'submitted' ? 'Reports you submit to LAHIT will appear here.' : 'There are no open rescue cases right now.' : 'New rescue reports will appear here.'
                    : 'Try another status filter to see more cases.'}
                </Text>
                {showCaseStatus && statusFilter !== 'all' ? (
                  <Pressable accessibilityRole="button" onPress={() => selectStatus('all')} style={styles.clearFilterButton}>
                    <Text style={styles.clearFilterText}>Show all cases</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          />
        )}

        {canReport && <Pressable accessibilityRole="button" style={styles.add} onPress={() => router.push('/report')}>
          <Ionicons name="add" size={24} color={colors.ink} />
          <Text style={styles.animalTitle}>Add rescue report</Text>
        </Pressable>}
        </View>
      </WorkspaceBody>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.button },
  paper: { flex: 1, backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  thumbnail: { width: '22%', maxWidth: 95, aspectRatio: 0.88, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', borderRadius: 15, overflow: 'hidden' },
  photo: { position: 'absolute', width: '100%', height: '100%' },
  add: { alignSelf: 'center', width: '90%', maxWidth: 600, minHeight: 50, marginVertical: 12, borderRadius: 17, backgroundColor: colors.amberSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  filterSection: { width: '100%', maxWidth: 1300, alignSelf: 'center', gap: 8, paddingHorizontal: workspace.gutter, paddingTop: 14, paddingBottom: 4 },
  filterSectionWide: { paddingHorizontal: 38 },
  listContent: { paddingHorizontal: workspace.gutter, paddingTop: 7, paddingBottom: 26 },
  listContentWide: { width: '100%', maxWidth: 1300, alignSelf: 'center', paddingHorizontal: 38, paddingTop: 8, paddingBottom: 36 },
  columnWrapper: { gap: 14 },
  emptyContent: { flexGrow: 1, paddingHorizontal: workspace.gutter, paddingTop: 7, paddingBottom: 26 },
  listHeading: { fontFamily: type.display, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, paddingHorizontal: 2 },
  listCount: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  refreshButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  refreshLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  listFooter: { paddingVertical: 18 },
  reportCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.border },
  reportCardWide: { flex: 1, minWidth: 0, minHeight: 145, marginBottom: 14, padding: 20, borderRadius: 22 },
  reportPressed: { opacity: 0.88, transform: [{ scale: 0.995 }] },
  reportHeading: { fontFamily: type.display, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  animalTitle: { flexShrink: 1, color: colors.ink, fontSize: 17, lineHeight: 22, fontFamily: 'DMBold' },
  reportDate: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  location: { marginTop: 5, color: colors.forestDeep, fontSize: 14, lineHeight: 19, fontFamily: 'DMBold' },
  description: { marginTop: 5, color: colors.body, fontSize: 14, lineHeight: 20, fontFamily: 'DM' },
  cardAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 9 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 26 },
  loadingText: { color: colors.body, fontSize: 13, fontWeight: '600' },
  stateWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  stateCard: { alignItems: 'center', padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  stateIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.redSoft },
  stateIconText: { color: colors.red, fontSize: 20, fontWeight: '900' },
  stateTitle: { marginTop: 14, color: colors.ink, fontSize: 18, fontWeight: '900' },
  stateBody: { marginTop: 7, color: colors.body, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  retryButton: { minHeight: 44, justifyContent: 'center', marginTop: 18, paddingHorizontal: 20, borderRadius: 13, backgroundColor: colors.button },
  retryText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  emptyCard: { alignItems: 'center', marginTop: 14, paddingHorizontal: 22, paddingVertical: 30, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  emptyMark: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.surfaceSoft },
  emptyMarkText: { color: colors.forest, fontSize: 20, fontWeight: '900' },
  emptyTitle: { marginTop: 14, color: colors.ink, fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyBody: { maxWidth: 260, marginTop: 7, color: colors.body, fontSize: 12, lineHeight: 19, textAlign: 'center' },
  clearFilterButton: { minHeight: 40, justifyContent: 'center', marginTop: 15, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.button },
  clearFilterText: { color: colors.white, fontSize: 11, fontWeight: '900' },
});
