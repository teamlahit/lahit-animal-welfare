import { friendlyError } from '../lib/friendly-error';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { usePublicForm } from '../components/publicForms';
import { useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../components/theme';
import { requestApi, responseData } from '../lib/api';
import { queueRecoveryEmail, takeRecoveryEmail } from '../lib/recovery-email';

export default function PasswordHelpScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const form = usePublicForm();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [resetId, setResetId] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const passwordInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  useFocusEffect(useCallback(() => {
    const suppliedEmail = takeRecoveryEmail();
    if (suppliedEmail) setEmail(suppliedEmail);
  }, []));

  function back() {
    queueRecoveryEmail(email);
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  }

  async function submit(resend = false) {
    if (pending.current || done) return;
    const address = email.trim().toLowerCase();
    const requestCode = resend || !resetId;
    const validation = requestCode
      ? (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? 'Enter the email on your LAHIT account.' : '')
      : code.length !== 6 ? 'Enter the six-digit code from your email.'
        : password.length < 8 ? 'Use at least 8 characters for your new password.'
          : password !== repeatPassword ? 'Both passwords must match.' : '';
    setError(validation);
    if (validation) return;
    pending.current = true;
    setWorking(true);
    try {
      const result = await responseData<{ success: boolean; resetId?: string }>(await requestApi('auth/password-reset', {
        method: requestCode ? 'POST' : 'PUT',
        body: JSON.stringify(requestCode ? { email: address } : { resetId, otp: code, password }),
      }));
      if (!result?.success || (requestCode && !result.resetId)) throw new Error('Password recovery is unavailable. Try again.');
      if (requestCode && result.resetId) {
        setResetId(result.resetId);
        setEmail(address);
        setCode('');
      } else {
        setPassword('');
        setRepeatPassword('');
        setCode('');
        setDone(true);
      }
    } catch (cause) {
      setError(friendlyError(cause, 'Password recovery is unavailable. Try again.'));
    } finally {
      pending.current = false;
      setWorking(false);
    }
  }

  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Password help" backLabel="Back to team sign-in" onBack={back} />
      <KeyboardAvoidingView style={form.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView contentContainerStyle={form.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={workspaceHeading.title}>{done ? 'Password changed' : resetId ? 'Enter your reset code' : 'Reset your password'}</Text>
          <Text style={workspaceHeading.subtitle}>{done ? 'Sign in with your new password.' : resetId
            ? `If your account matches ${email}, check your inbox for a six-digit code. It expires in 15 minutes.`
            : 'Enter the email address you use for LAHIT Connect. We’ll send a code to reset your password.'}</Text>
          {done ? <Pressable accessibilityRole="button" onPress={back} style={form.button}><Text style={form.buttonText}>Back to sign-in</Text></Pressable> : (
            <View style={form.card}>
              {resetId ? (
                <>
                  <Text style={form.label}>Six-digit code</Text>
                  <TextInput accessibilityLabel="Six-digit code" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} autoComplete="sms-otp" textContentType="oneTimeCode" keyboardType="number-pad" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordInput.current?.focus()} style={form.input} />
                  <View style={styles.passwordLabel}>
                    <Text style={form.label}>New password</Text>
                    <Pressable accessibilityRole="button" onPress={() => setVisible(!visible)} style={styles.link}><Text style={styles.linkText}>{visible ? 'Hide passwords' : 'Show passwords'}</Text></Pressable>
                  </View>
                  <TextInput ref={passwordInput} accessibilityLabel="New password" value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} maxLength={72} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => confirmInput.current?.focus()} style={form.input} />
                  <Text style={form.label}>Confirm new password</Text>
                  <TextInput ref={confirmInput} accessibilityLabel="Confirm new password" value={repeatPassword} onChangeText={setRepeatPassword} autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} maxLength={72} returnKeyType="done" onSubmitEditing={() => void submit()} style={form.input} />
                </>
              ) : (
                <>
                  <Text style={form.label}>Account email</Text>
                  <TextInput accessibilityLabel="Account email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254} returnKeyType="send" onSubmitEditing={() => void submit()} style={form.input} />
                </>
              )}
              {error ? <Text accessibilityRole="alert" style={form.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={working} onPress={() => void submit()} style={[form.button, working && form.disabled]}>
                {working ? <ActivityIndicator color={colors.white} /> : <Text style={form.buttonText}>{resetId ? 'Change password' : 'Email me a code'}</Text>}
              </Pressable>
              {resetId ? (
                <View style={styles.links}>
                  <Pressable accessibilityRole="button" disabled={working} onPress={() => void submit(true)} style={styles.link}><Text style={styles.linkText}>Send a new code</Text></Pressable>
                  <Pressable accessibilityRole="button" disabled={working} onPress={() => { setResetId(''); setCode(''); setError(''); }} style={styles.link}><Text style={styles.linkText}>Change email</Text></Pressable>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const makeStyles = (colors: Palette) => StyleSheet.create({
  passwordLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
});
