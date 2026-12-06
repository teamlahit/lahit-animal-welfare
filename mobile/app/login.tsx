import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BrandLockup from '../components/BrandLockup';
import { colors } from '../components/theme';
import { publicSiteUrl } from '../lib/api';
import { useSession } from '../lib/session';

export default function LoginScreen() {
  const router = useRouter();
  const { login, status } = useSession();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'signedIn') router.replace('/cases');
  }, [router, status]);

  async function submit() {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      router.replace('/cases');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function openReset(path: string) {
    const url = publicSiteUrl(path);
    if (!url) {
      setError('The LAHIT server address is missing. Restart the app after setting it.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setError('Could not open the password page. Please try again.');
    }
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.loadingPanel}>
          <BrandLockup />
          <ActivityIndicator size="large" color={colors.forest} />
          <Text style={styles.loadingText}>Connecting to your workspace…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.shell}>
            <BrandLockup />

            <View style={styles.intro}>
              <View style={styles.eyebrowPill}><View style={styles.eyebrowDot} /><Text style={styles.eyebrow}>TEAM SIGN IN</Text></View>
              <Text accessibilityRole="header" style={styles.title}>Welcome back</Text>
              <Text style={styles.subtitle}>Sign in to continue to the LAHIT rescue workspace.</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.formTitle}>Your account</Text>
              <Text style={styles.formHint}>Use the email and password linked to your LAHIT account.</Text>

              <Text style={styles.label}>Email address</Text>
              <View style={[styles.inputShell, emailFocused && styles.inputFocused]}>
                <TextInput
                  accessibilityLabel="Email address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  onBlur={() => setEmailFocused(false)}
                  onChangeText={setEmail}
                  onFocus={() => setEmailFocused(true)}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.muted}
                  returnKeyType="next"
                  style={styles.input}
                  textContentType="emailAddress"
                  value={email}
                />
              </View>

              <View style={styles.passwordHeading}>
                <Text style={styles.label}>Password</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword((value) => !value)} hitSlop={8}>
                  <Text style={styles.showPassword}>{showPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>
              <View style={[styles.inputShell, passwordFocused && styles.inputFocused]}>
                <TextInput
                  ref={passwordRef}
                  accessibilityLabel="Password"
                  autoCapitalize="none"
                  autoComplete="current-password"
                  autoCorrect={false}
                  onBlur={() => setPasswordFocused(false)}
                  onChangeText={setPassword}
                  onFocus={() => setPasswordFocused(true)}
                  onSubmitEditing={() => void submit()}
                  placeholder="Enter your password"
                  placeholderTextColor={colors.muted}
                  returnKeyType="go"
                  secureTextEntry={!showPassword}
                  style={styles.input}
                  textContentType="password"
                  value={password}
                />
              </View>

              {error ? (
                <View accessibilityRole="alert" style={styles.errorBox}>
                  <Text style={styles.errorMark}>!</Text>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={busy || !email.trim() || !password}
                onPress={() => void submit()}
                style={({ pressed }) => [styles.primaryButton, (pressed || busy) && styles.primaryPressed, (!email.trim() || !password) && styles.primaryDisabled]}
              >
                {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Sign in</Text>}
              </Pressable>
            </View>

            <View style={styles.recoveryCard}>
              <Text style={styles.recoveryTitle}>Need help signing in?</Text>
              <Text style={styles.recoveryText}>Set or reset your password using the LAHIT account page.</Text>
              <View style={styles.recoveryActions}>
                <Pressable accessibilityRole="link" onPress={() => void openReset('/candidate/forgot/')} style={styles.recoveryLink}>
                  <Text style={styles.recoveryLinkText}>Volunteer password</Text>
                  <Text style={styles.linkArrow}>›</Text>
                </Pressable>
                <Pressable accessibilityRole="link" onPress={() => void openReset('/admin/forgot/')} style={styles.recoveryLink}>
                  <Text style={styles.recoveryLinkText}>Admin password</Text>
                  <Text style={styles.linkArrow}>›</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.footer}>Access is for approved LAHIT volunteers and staff.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 28 },
  shell: { alignSelf: 'center', width: '100%', maxWidth: 480 },
  loadingPanel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, padding: 28 },
  loadingText: { color: colors.body, fontSize: 14, fontWeight: '600' },
  intro: { marginTop: 34, marginBottom: 22 },
  eyebrowPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: '#eee9df' },
  eyebrowDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: colors.terracotta },
  eyebrow: { color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 12, color: colors.ink, fontSize: 34, fontWeight: '900', letterSpacing: -1.3 },
  subtitle: { maxWidth: 350, marginTop: 7, color: colors.body, fontSize: 15, lineHeight: 22 },
  card: { padding: 21, borderWidth: 1, borderColor: colors.border, borderRadius: 24, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  formTitle: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  formHint: { marginTop: 4, marginBottom: 22, color: colors.muted, fontSize: 12, lineHeight: 18 },
  label: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  inputShell: { minHeight: 54, justifyContent: 'center', marginTop: 8, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: '#fbfcfa' },
  inputFocused: { borderColor: colors.forest, backgroundColor: colors.white },
  input: { minHeight: 52, paddingVertical: 0, color: colors.ink, fontSize: 15 },
  passwordHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 17 },
  showPassword: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 15, padding: 12, borderRadius: 13, backgroundColor: colors.redSoft },
  errorMark: { width: 18, height: 18, overflow: 'hidden', borderRadius: 99, color: colors.white, backgroundColor: colors.red, fontSize: 12, fontWeight: '900', textAlign: 'center', lineHeight: 18 },
  errorText: { flex: 1, color: colors.red, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  primaryButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 20, borderRadius: 15, backgroundColor: colors.forest },
  primaryPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  primaryDisabled: { opacity: 0.45 },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: '900', letterSpacing: 0.2 },
  recoveryCard: { marginTop: 14, padding: 17, borderRadius: 19, backgroundColor: colors.surfaceSoft },
  recoveryTitle: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  recoveryText: { marginTop: 4, color: colors.body, fontSize: 11, lineHeight: 16 },
  recoveryActions: { flexDirection: 'row', gap: 9, marginTop: 13 },
  recoveryLink: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 10, borderWidth: 1, borderColor: '#d5e1d6', borderRadius: 12, backgroundColor: colors.white },
  recoveryLinkText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  linkArrow: { color: colors.forest, fontSize: 18, lineHeight: 20 },
  footer: { marginTop: 18, color: colors.muted, fontSize: 10, textAlign: 'center' },
});
