import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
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

function roleTitle(user: MobileUser | null) {
  return user?.role === 'volunteer' ? 'Your assigned cases' : 'Rescue inbox';
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

export default function CasesScreen() {
  const router = useRouter();
  const { apiFetch, logout, status, user } = useSession();
  const [reports, setReports] = useState<Report[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const loadReports = useCallback(async (pullToRefresh = false, cursor: string | null = null) => {
    if (pullToRefresh) setRefreshing(true);
    else if (cursor) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ limit: '25' });
      if (cursor) query.set('cursor', cursor);
      const response = await apiFetch<ReportListResponse>(`reports?${query.toString()}`);
      setReports((current) => cursor ? [...current, ...(response.data || [])] : (response.data || []));
      setNextCursor(response.page?.nextCursor || null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load rescue cases.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (status === 'signedIn') loadReports();
    if (status === 'signedOut') router.replace('/login');
  }, [loadReports, router, status]);

  async function signOut() {
    await logout();
    router.replace('/login');
  }

  function openReport(report: Report) {
    router.push({ pathname: '/cases/[id]', params: { id: report.id } });
  }

  function loadMore() {
    if (nextCursor && !loadingMore) loadReports(false, nextCursor);
  }

  function renderReport({ item }: { item: Report }) {
    return (
      <Pressable accessibilityRole="button" onPress={() => openReport(item)} style={({ pressed }) => [styles.report, pressed && styles.pressed]}>
        <View style={styles.reportTop}>
          <Text style={styles.animal}>{item.animalType} rescue</Text>
          <Text style={[styles.statusBadge, item.status === 'resolved' ? styles.resolvedBadge : styles.openBadge]}>{item.status}</Text>
        </View>
        <Text style={styles.location} numberOfLines={2}>{item.location || 'Location not provided'}</Text>
        <Text style={styles.description} numberOfLines={3}>{item.description || 'No description provided.'}</Text>
        <Text style={styles.date}>Reported {dateLabel(item.createdAt)}</Text>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>{user?.role === 'volunteer' ? 'VOLUNTEER SPACE' : 'ADMIN SPACE'}</Text>
          <Text accessibilityRole="header" style={styles.title}>{roleTitle(user)}</Text>
          <Text style={styles.greeting}>Signed in as {user?.name || user?.email}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={signOut} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#1c563e" /><Text style={styles.loadingText}>Loading cases…</Text></View>
      ) : error ? (
        <View style={styles.stateCard}>
          <Text style={styles.stateTitle}>Couldn’t load cases</Text>
          <Text style={styles.stateBody}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => loadReports()} style={styles.retryButton}><Text style={styles.retryText}>Try again</Text></Pressable>
        </View>
      ) : (
        <FlatList
          contentContainerStyle={reports.length ? styles.listContent : styles.emptyContent}
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderReport}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadReports(true)} tintColor="#1c563e" />}
          ListHeaderComponent={<Text style={styles.listLabel}>{reports.length} {reports.length === 1 ? 'case' : 'cases'}</Text>}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.listFooter} color="#1c563e" /> : null}
          ListEmptyComponent={(
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>No cases here yet</Text>
              <Text style={styles.stateBody}>{user?.role === 'volunteer' ? 'Cases assigned to you will appear here.' : 'New rescue reports will appear here.'}</Text>
            </View>
          )}
        />
      )}
      <View style={styles.footer}><Text style={styles.footerText}>Read-only preview · rescue actions come in Phase 2</Text></View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f4f6ef' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 },
  headerText: { flex: 1 },
  eyebrow: { color: '#bd684e', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  title: { marginTop: 5, color: '#18382a', fontSize: 25, fontWeight: '900', letterSpacing: -0.6 },
  greeting: { marginTop: 5, color: '#647469', fontSize: 12 },
  logoutButton: { paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: '#d3dfd4', borderRadius: 12, backgroundColor: '#fff' },
  logoutText: { color: '#244835', fontSize: 12, fontWeight: '800' },
  listContent: { paddingHorizontal: 18, paddingBottom: 22 },
  emptyContent: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 22 },
  listLabel: { marginHorizontal: 2, marginBottom: 10, color: '#718076', fontSize: 12, fontWeight: '700' },
  listFooter: { paddingVertical: 16 },
  report: { marginBottom: 12, padding: 17, borderRadius: 19, backgroundColor: '#fff', shadowColor: '#18382a', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  pressed: { opacity: 0.75 },
  reportTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  animal: { color: '#18382a', fontSize: 16, fontWeight: '900' },
  statusBadge: { overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 30, fontSize: 10, fontWeight: '900', textTransform: 'capitalize' },
  openBadge: { color: '#86582b', backgroundColor: '#fff1d9' },
  resolvedBadge: { color: '#1c563e', backgroundColor: '#e7f3e9' },
  location: { marginTop: 12, color: '#315541', fontSize: 14, fontWeight: '800' },
  description: { marginTop: 7, color: '#647469', fontSize: 13, lineHeight: 19 },
  date: { marginTop: 13, color: '#8a978e', fontSize: 10, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#647469', fontSize: 14 },
  stateCard: { marginTop: 18, padding: 24, borderRadius: 22, backgroundColor: '#fff' },
  stateTitle: { color: '#18382a', fontSize: 18, fontWeight: '900' },
  stateBody: { marginTop: 8, color: '#647469', fontSize: 14, lineHeight: 21 },
  retryButton: { alignSelf: 'flex-start', marginTop: 18, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12, backgroundColor: '#1c563e' },
  retryText: { color: '#fff', fontWeight: '900' },
  footer: { paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#dce5dc' },
  footerText: { color: '#87938a', fontSize: 10, textAlign: 'center' },
});
