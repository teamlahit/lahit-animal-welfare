import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { publicSiteUrl } from '../lib/api';
import { useSession } from '../lib/session';

export default function LoginScreen() {
  const router = useRouter();
  const { login, status } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'signedIn') router.replace('/cases');
  }, [router, status]);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      router.replace('/cases');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function openReset(path: string) {
    const url = publicSiteUrl(path);
    if (!url) {
      setError('The LAHIT API address is missing. Restart the app after setting it.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setError('Could not open the password reset page.');
    }
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.center}><ActivityIndicator size="large" color="#1c563e" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandMark}><Text style={styles.brandPaw}>✦</Text></View>
        <Text style={styles.eyebrow}>LAHIT ANIMAL WELFARE</Text>
        <Text accessibilityRole="header" style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in with your approved LAHIT admin or volunteer account.</Text>

        <View style={styles.card}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            accessibilityLabel="Email address"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor="#8a978e"
            value={email}
            onChangeText={setEmail}
            style={styles.input}
            textContentType="emailAddress"
          />

          <Text style={[styles.label, styles.passwordLabel]}>Password</Text>
          <TextInput
            accessibilityLabel="Password"
            autoCapitalize="none"
            autoComplete="current-password"
            placeholder="Enter your password"
            placeholderTextColor="#8a978e"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            returnKeyType="go"
            style={styles.input}
            textContentType="password"
          />

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <Pressable
            accessibilityRole="button"
            disabled={busy || !email.trim() || !password}
            onPress={submit}
            style={({ pressed }) => [styles.primaryButton, (pressed || busy || !email.trim() || !password) && styles.dimmed]}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Sign in</Text>}
          </Pressable>

          <Text style={styles.helpHeading}>Need to set or reset a password?</Text>
          <View style={styles.resetRow}>
            <Pressable accessibilityRole="link" onPress={() => openReset('/candidate/forgot/')}>
              <Text style={styles.link}>Volunteer</Text>
            </Pressable>
            <Text style={styles.separator}>·</Text>
            <Pressable accessibilityRole="link" onPress={() => openReset('/admin/forgot/')}>
              <Text style={styles.link}>Admin</Text>
            </Pressable>
          </View>
          <Text style={styles.note}>Volunteer invitation links open the existing LAHIT password setup page.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f4f6ef' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brandMark: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#1c563e' },
  brandPaw: { color: '#fff', fontSize: 26, fontWeight: '900' },
  eyebrow: { marginTop: 26, color: '#bd684e', fontSize: 11, fontWeight: '900', letterSpacing: 1.7 },
  title: { marginTop: 8, color: '#18382a', fontSize: 34, fontWeight: '900', letterSpacing: -1.2 },
  subtitle: { marginTop: 8, color: '#647469', fontSize: 15, lineHeight: 22 },
  card: { marginTop: 28, padding: 22, borderRadius: 24, backgroundColor: '#fff', shadowColor: '#18382a', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  label: { color: '#244835', fontSize: 13, fontWeight: '800' },
  passwordLabel: { marginTop: 18 },
  input: { minHeight: 52, marginTop: 8, paddingHorizontal: 15, borderWidth: 1, borderColor: '#dce5dc', borderRadius: 13, backgroundColor: '#fbfcf9', color: '#18382a', fontSize: 15 },
  error: { marginTop: 14, color: '#a83f31', fontSize: 13, lineHeight: 19, fontWeight: '700' },
  primaryButton: { minHeight: 52, marginTop: 22, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#1c563e' },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  dimmed: { opacity: 0.55 },
  helpHeading: { marginTop: 22, color: '#647469', fontSize: 12, textAlign: 'center' },
  resetRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 8 },
  link: { color: '#1c563e', fontSize: 14, fontWeight: '900', textDecorationLine: 'underline' },
  separator: { color: '#8a978e' },
  note: { marginTop: 14, color: '#87938a', fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
