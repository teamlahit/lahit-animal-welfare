import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { usePublicForm } from '../components/publicForms';
import { useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../components/theme';
import { requestPublicApi } from '../lib/api';

type DonationSettings = {
  upiId?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankName?: string;
  bankBranch?: string;
};

export default function DonateScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const form = usePublicForm();
  const router = useRouter();
  const [settings, setSettings] = useState<DonationSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paymentError, setPaymentError] = useState('');
  const configuredUpi = settings?.upiId?.trim() || '';
  const upi = configuredUpi.toLowerCase() !== 'lahit@upi' && /^[\w.-]+@[\w.-]+$/.test(configuredUpi) ? configuredUpi : '';
  const bank = [
    ['Account holder', settings?.bankAccountName],
    ['Account number', settings?.bankAccountNumber],
    ['IFSC', settings?.bankIfscCode],
    ['Bank', settings?.bankName],
    ['Branch', settings?.bankBranch],
  ];
  const bankConfigured = Boolean(settings?.bankAccountNumber?.trim() && settings?.bankIfscCode?.trim());

  useEffect(() => {
    let active = true;
    requestPublicApi<{ success: boolean; data: DonationSettings }>('settings').then((result) => {
      if (!result.success || !result.data) throw new Error('Donation details unavailable');
      if (active) setSettings(result.data);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [attempt]);

  async function openPaymentApp() {
    setPaymentError('');
    const params = new URLSearchParams({ pa: upi, pn: 'LAHIT Animal Welfare Group', cu: 'INR' });
    try {
      await Linking.openURL(`upi://pay?${params}`);
    } catch {
      setPaymentError('No UPI app could open. Copy the UPI ID or use a bank transfer.');
    }
  }

  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Donate" backLabel="Back to home" onBack={() => router.canGoBack() ? router.back() : router.replace('/')} />
      <ScrollView contentContainerStyle={form.content}>
        <Text accessibilityRole="header" style={workspaceHeading.title}>Support animal rescue</Text>
        <Text style={workspaceHeading.subtitle}>Donate directly to LAHIT Animal Welfare Group.</Text>
        {failed ? (
          <View style={form.card}>
            <Text accessibilityRole="alert" style={form.error}>Donation details couldn’t load.</Text>
            <Pressable accessibilityRole="button" onPress={() => { setFailed(false); setAttempt((value) => value + 1); }} style={form.button}>
              <Text style={form.buttonText}>Try again</Text>
            </Pressable>
          </View>
        ) : !settings ? (
          <ActivityIndicator style={styles.loader} color={colors.forest} accessibilityLabel="Loading donation details" />
        ) : (
          <>
            {!upi && !bankConfigured ? <Text style={[form.copy, styles.unavailable]}>Donation details aren’t available right now. Please check back later.</Text> : null}
            {upi ? (
              <View style={form.card}>
                <Text accessibilityRole="header" style={form.cardTitle}>UPI</Text>
                <Text style={form.label}>UPI ID</Text>
                <Text selectable style={styles.detail}>{upi}</Text>
                <Text style={form.copy}>{Platform.OS === 'android' ? 'Choose an amount and confirm in your UPI app. You can also press and hold the ID to copy it.' : 'Select the UPI ID to copy it into your payment app.'}</Text>
                {Platform.OS === 'android' ? (
                  <Pressable accessibilityRole="button" onPress={() => void openPaymentApp()} style={form.button}>
                    <Text style={form.buttonText}>Open UPI app</Text>
                  </Pressable>
                ) : null}
                {paymentError ? <Text accessibilityRole="alert" style={form.error}>{paymentError}</Text> : null}
              </View>
            ) : null}
            {bankConfigured ? (
              <View style={form.card}>
                <Text accessibilityRole="header" style={form.cardTitle}>Bank transfer</Text>
                {bank.map(([label, value]) => value?.trim() ? (
                  <View key={label} style={styles.bankRow}>
                    <Text style={form.label}>{label}</Text>
                    <Text selectable style={styles.detail}>{value.trim()}</Text>
                  </View>
                ) : null)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  loader: { marginTop: 28 },
  unavailable: { marginTop: 20 },
  detail: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  bankRow: { gap: 4, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
