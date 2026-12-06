import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '../../lib/session';

type ReportDetail = {
  id: string;
  animalType: string;
  status: string;
  location: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  reporter?: { name: string; email: string; phone: string };
};

export default function CaseDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { apiFetch, status, user } = useSession();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    if (!id) {
      setError('The case link is invalid.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ success: boolean; data: ReportDetail }>(`reports/${encodeURIComponent(id)}`);
      setReport(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this case.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, id]);

  useEffect(() => {
    if (status === 'signedIn') loadReport();
    if (status === 'signedOut') router.replace('/login');
  }, [loadReport, router, status]);

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Cases</Text>
        </Pressable>
        <Text style={styles.topTitle}>Case details</Text>
        <View style={styles.balance} />
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#1c563e" /><Text style={styles.muted}>Loading case…</Text></View>
      ) : error ? (
        <View style={styles.messageCard}>
          <Text style={styles.title}>Case unavailable</Text>
          <Text style={styles.muted}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={loadReport} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable>
        </View>
      ) : report ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heroCard}>
            <Text style={styles.eyebrow}>RESCUE CASE</Text>
            <Text accessibilityRole="header" style={[styles.title, styles.heroCardTitle]}>{report.animalType} rescue</Text>
            <Text style={styles.status}>{report.status}</Text>
            <Text style={styles.label}>Location</Text>
            <Text style={styles.heroValue}>{report.location || 'Not provided'}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>What was reported</Text>
            <Text style={styles.description}>{report.description || 'No description provided.'}</Text>
            <Text style={styles.date}>Reported {new Date(report.createdAt).toLocaleString()}</Text>
          </View>

          {report.reporter && (user?.role === 'admin' || user?.role === 'editor') ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Reporter</Text>
              <Text style={styles.value}>{report.reporter.name}</Text>
              {report.reporter.phone ? <Text style={styles.contact}>{report.reporter.phone}</Text> : null}
              {report.reporter.email ? <Text style={styles.contact}>{report.reporter.email}</Text> : null}
            </View>
          ) : null}

          <Text style={styles.footer}>Read-only in Phase 1. Case actions will be added in Phase 2.</Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f4f6ef' },
  topBar: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  backButton: { minWidth: 82, paddingVertical: 10 },
  backText: { color: '#1c563e', fontSize: 14, fontWeight: '900' },
  topTitle: { color: '#18382a', fontSize: 14, fontWeight: '900' },
  balance: { width: 82 },
  content: { padding: 18, paddingBottom: 34, gap: 12 },
  heroCard: { padding: 22, borderRadius: 24, backgroundColor: '#1c563e' },
  eyebrow: { color: '#c7dfc9', fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { marginTop: 8, color: '#18382a', fontSize: 24, fontWeight: '900' },
  heroCardTitle: { color: '#fff' },
  status: { alignSelf: 'flex-start', overflow: 'hidden', marginTop: 12, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 30, color: '#18382a', backgroundColor: '#e5f1e5', fontSize: 11, fontWeight: '900', textTransform: 'capitalize' },
  label: { marginTop: 22, color: '#c7dfc9', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  heroValue: { marginTop: 6, color: '#fff', fontSize: 15, fontWeight: '700', lineHeight: 22 },
  card: { padding: 20, borderRadius: 21, backgroundColor: '#fff' },
  sectionTitle: { color: '#18382a', fontSize: 16, fontWeight: '900' },
  description: { marginTop: 10, color: '#52665a', fontSize: 14, lineHeight: 22 },
  date: { marginTop: 16, color: '#8a978e', fontSize: 11, fontWeight: '700' },
  value: { marginTop: 8, color: '#244835', fontSize: 15, fontWeight: '700', lineHeight: 22 },
  contact: { marginTop: 8, color: '#52665a', fontSize: 13 },
  footer: { paddingHorizontal: 8, paddingVertical: 12, color: '#87938a', fontSize: 11, lineHeight: 16, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  muted: { marginTop: 8, color: '#647469', fontSize: 14, lineHeight: 21 },
  messageCard: { margin: 18, padding: 24, borderRadius: 22, backgroundColor: '#fff' },
  button: { alignSelf: 'flex-start', marginTop: 18, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12, backgroundColor: '#1c563e' },
  buttonText: { color: '#fff', fontWeight: '900' },
});
