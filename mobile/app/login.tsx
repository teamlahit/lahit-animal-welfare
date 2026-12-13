import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import BrandLockup from '../components/BrandLockup';
import { colors } from '../components/theme';
import { useSession } from '../lib/session';

export default function LoginScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 1120;
  const router = useRouter();
  const { login, status } = useSession();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const focusedInput = useRef<ComponentRef<typeof TextInput> | null>(null);
  const viewportHeight = useRef(0);
  const scrollOffset = useRef(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const revealFocusedInput = useCallback(() => {
    if (Platform.OS === 'web') return;
    requestAnimationFrame(() => {
      const scroll = scrollRef.current;
      const input = focusedInput.current;
      const content = scroll?.getInnerViewRef();
      if (!scroll || !content || !input?.isFocused() || !viewportHeight.current) return;

      input.measureLayout(content, (_left, top, _width, height) => {
        if (!input.isFocused() || input !== focusedInput.current) return;
        const gap = 16;
        const offset = scrollOffset.current;
        const lastOffsetForTop = top - gap;
        const firstOffsetForBottom = top + height + gap - viewportHeight.current;
        const nextOffset = Math.max(0, Math.min(lastOffsetForTop, Math.max(offset, firstOffsetForBottom)));
        if (Math.abs(nextOffset - offset) >= 1) scroll.scrollTo({ y: nextOffset, animated: false });
      });
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = Keyboard.addListener('keyboardDidShow', revealFocusedInput);
    return () => subscription.remove();
  }, [revealFocusedInput]);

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
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[styles.content, isWide && styles.contentWide]}
          keyboardShouldPersistTaps="handled"
          onLayout={({ nativeEvent }) => {
            viewportHeight.current = nativeEvent.layout.height;
            revealFocusedInput();
          }}
          onScroll={({ nativeEvent }) => { scrollOffset.current = nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.shell, isWide && styles.shellWide]}>
            <View style={[styles.introColumn, isWide && styles.introColumnWide]}>
              <BrandLockup />

              <View style={[styles.intro, isWide && styles.introWide]}>
                <View style={styles.eyebrowPill}><View style={styles.eyebrowDot} /><Text style={styles.eyebrow}>TEAM SIGN IN</Text></View>
                <Text accessibilityRole="header" style={[styles.title, isWide && styles.titleWide]}>Welcome back</Text>
                <Text style={styles.subtitle}>Sign in to continue to the LAHIT rescue workspace.</Text>
              </View>

              {isWide ? (
                <View style={styles.featurePanel}>
                  <Text style={styles.featureEyebrow}>LAHIT CONNECT</Text>
                  <Text style={styles.featureTitle}>Rescue coordination, made clearer.</Text>
                  <Text style={styles.featureBody}>A shared workspace for the people reviewing reports and supporting animals in need.</Text>
                  <View style={styles.featureDivider} />
                  <View style={styles.featurePoint}><Text style={styles.featurePointMark}>01</Text><Text style={styles.featurePointText}>Review incoming rescue reports</Text></View>
                  <View style={styles.featurePoint}><Text style={styles.featurePointMark}>02</Text><Text style={styles.featurePointText}>Coordinate volunteer response</Text></View>
                  <View style={styles.featurePoint}><Text style={styles.featurePointMark}>03</Text><Text style={styles.featurePointText}>Keep case updates together</Text></View>
                </View>
              ) : null}
              {isWide ? <Text style={[styles.footer, styles.footerWide]}>Access is for approved LAHIT volunteers and staff.</Text> : null}
            </View>

            <View style={[styles.card, isWide && styles.cardWide]}>
              <Text style={styles.formTitle}>Your account</Text>
              <Text style={styles.formHint}>Use the email and password linked to your LAHIT account.</Text>

              <Text style={styles.label}>Email address</Text>
              <View style={[styles.inputShell, emailFocused && styles.inputFocused]}>
                <TextInput
                  ref={emailRef}
                  accessibilityLabel="Email address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  onBlur={() => setEmailFocused(false)}
                  onChangeText={setEmail}
                  onFocus={() => {
                    setEmailFocused(true);
                    focusedInput.current = emailRef.current;
                    revealFocusedInput();
                  }}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.muted}
                  returnKeyType="next"
                  submitBehavior="submit"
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
                  onFocus={() => {
                    setPasswordFocused(true);
                    focusedInput.current = passwordRef.current;
                    revealFocusedInput();
                  }}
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
              <Pressable accessibilityRole="link" disabled={busy} onPress={() => router.replace('/')} style={styles.recoveryLink}>
                <Text style={styles.recoveryLinkText}>Back to public services</Text>
              </Pressable>
              <View style={styles.recoveryDivider} />
              <Text style={styles.recoveryTitle}>Need to set or reset a password?</Text>
              <Pressable accessibilityRole="link" accessibilityLabel="Request a reset email" onPress={() => router.push('/password-help')} style={styles.recoveryLink}>
                <Text style={styles.recoveryLinkText}>Request a reset email</Text>
                <Text style={styles.linkArrow}>›</Text>
              </Pressable>
            </View>

            {!isWide ? <Text style={styles.footer}>Access is for approved LAHIT volunteers and staff.</Text> : null}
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
  contentWide: { paddingHorizontal: 56, paddingVertical: 48 },
  shell: { alignSelf: 'center', width: '100%', maxWidth: 480 },
  shellWide: { maxWidth: 1160, flexDirection: 'row', alignItems: 'center', gap: 76 },
  introColumn: { width: '100%' },
  introColumnWide: { flex: 1, minWidth: 0 },
  loadingPanel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, padding: 28 },
  loadingText: { color: colors.body, fontSize: 14, fontWeight: '600' },
  intro: { marginTop: 34, marginBottom: 22 },
  introWide: { marginTop: 48, marginBottom: 28 },
  eyebrowPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: '#eee9df' },
  eyebrowDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: colors.terracotta },
  eyebrow: { color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 12, color: colors.ink, fontSize: 34, fontWeight: '900', letterSpacing: -1.3 },
  titleWide: { fontSize: 52, letterSpacing: -2.2 },
  subtitle: { maxWidth: 350, marginTop: 7, color: colors.body, fontSize: 15, lineHeight: 22 },
  featurePanel: { maxWidth: 475, padding: 22, borderWidth: 1, borderColor: '#dce6dc', borderRadius: 20, backgroundColor: '#edf3ed' },
  featureEyebrow: { color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  featureTitle: { marginTop: 7, color: colors.ink, fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
  featureBody: { marginTop: 6, color: colors.body, fontSize: 12, lineHeight: 18 },
  featureDivider: { height: StyleSheet.hairlineWidth, marginVertical: 15, backgroundColor: '#d4dfd4' },
  featurePoint: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 8 },
  featurePointMark: { color: colors.terracotta, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  featurePointText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  card: { padding: 21, borderWidth: 1, borderColor: colors.border, borderRadius: 24, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  cardWide: { width: 430, maxWidth: '48%', padding: 30, borderRadius: 26 },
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
  recoveryDivider: { height: StyleSheet.hairlineWidth, marginTop: 20, marginBottom: 16, backgroundColor: colors.border },
  recoveryTitle: { color: colors.body, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  recoveryLink: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 9, borderRadius: 12, backgroundColor: colors.surfaceSoft },
  recoveryLinkText: { color: colors.forest, fontSize: 10, fontWeight: '800' },
  linkArrow: { color: colors.forest, fontSize: 16, lineHeight: 18 },
  footer: { marginTop: 18, color: colors.muted, fontSize: 10, textAlign: 'center' },
  footerWide: { marginTop: 20, textAlign: 'left' },
});
