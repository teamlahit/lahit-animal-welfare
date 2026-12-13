import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { publicForm as form } from '../components/publicForms';
import { colors, workspaceHeading } from '../components/theme';
import { requestPublicApi } from '../lib/api';

export default function PasswordHelpScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/login');
  }

  async function submit() {
    if (pending.current || sent) return;
    const address = email.trim().toLowerCase();
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Enter the email address on your LAHIT account.');
      return;
    }

    pending.current = true;
    setSending(true);
    setError('');
    try {
      const result = await requestPublicApi<{ success: boolean }>('auth/forgot', { email: address });
      if (!result.success) throw new Error('Password help is unavailable right now. Please try again.');
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password help is unavailable right now. Please try again.');
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Password help" backLabel="Back to team sign-in" onBack={back} />
      <KeyboardAvoidingView style={form.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={form.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={workspaceHeading.title}>{sent ? 'Check your email' : 'Set or reset your password'}</Text>
          <Text style={workspaceHeading.subtitle}>{sent
            ? 'If a LAHIT account matches that address, you’ll receive a secure reset link by email.'
            : 'Use the email address linked to your LAHIT team account.'}</Text>
          {sent ? (
            <Pressable accessibilityRole="button" onPress={back} style={form.button}>
              <Text style={form.buttonText}>Back to sign-in</Text>
            </Pressable>
          ) : (
            <View style={form.card}>
              <Text style={form.label}>Account email</Text>
              <TextInput accessibilityLabel="Account email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254} returnKeyType="send" onSubmitEditing={() => void submit()} style={form.input} />
              {error ? <Text accessibilityRole="alert" style={form.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={sending} onPress={() => void submit()} style={[form.button, sending && form.disabled]}>
                {sending ? <ActivityIndicator color={colors.white} accessibilityLabel="Requesting reset email" /> : <Text style={form.buttonText}>Send reset email</Text>}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
