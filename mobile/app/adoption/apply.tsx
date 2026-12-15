import { friendlyError } from '../../lib/friendly-error';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../../components/WorkspaceHeader';
import { workspace, useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../../components/theme';
import { requestPublicApi } from '../../lib/api';
import { publicReadCache } from '../../lib/read-cache';

const homeTypes = ['Apartment', 'Independent house', 'Farm', 'Other'];

export default function AdoptionApplicationScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const router = useRouter();
  const { animalId, animalName } = useLocalSearchParams<{ animalId?: string; animalName?: string }>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [homeType, setHomeType] = useState('');
  const [experience, setExperience] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const pending = useRef(false);

  async function submit() {
    if (pending.current || submitted) return;
    setError('');
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || phone.replace(/\D/g, '').length < 5 || !location.trim() || !homeType) {
      setError('Enter your name, email, phone, location and home type.');
      return;
    }
    pending.current = true;
    setSubmitting(true);
    try {
      const response = await requestPublicApi<{ success: boolean }>('adoption-inquiries', {
        ...(animalId ? { animalId } : {}),
        applicantName: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        location: location.trim(),
        homeType,
        experience: experience.trim(),
        message: message.trim(),
      });
      if (!response?.success) throw new Error('The LAHIT server did not confirm your enquiry. Please try again.');
      publicReadCache.invalidate('animals');
      setSubmitted(true);
    } catch (cause) {
      setError(friendlyError(cause, 'Your enquiry could not be sent. Please try again.'));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  function backToAdoption() {
    if (pending.current) return;
    if (router.canGoBack()) router.back();
    else router.replace('/adoption');
  }

  return (
    <SafeAreaView style={styles.page}>
      <WorkspaceHeader title="Adoption enquiry" backLabel="Back to adoption listings" onBack={backToAdoption} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {submitted ? (
            <>
              <Text accessibilityRole="header" style={workspaceHeading.title}>Adoption enquiry received</Text>
              <Text style={workspaceHeading.subtitle}>The LAHIT team will review your enquiry and follow up using the details you provided.</Text>
              <Pressable accessibilityRole="button" onPress={backToAdoption} style={styles.submit}>
                <Text style={styles.submitText}>Back to adoption</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={workspaceHeading.title}>{animalId && animalName ? `Apply to adopt ${animalName}` : 'Adoption enquiry'}</Text>
              <Text style={workspaceHeading.subtitle}>Tell us how to contact you and a little about the home you can offer.</Text>
              <View style={styles.form}>
                <Text style={styles.label}>Full name *</Text>
                <TextInput accessibilityLabel="Full name" value={name} onChangeText={setName} autoComplete="name" maxLength={160} style={styles.input} />
                <Text style={styles.label}>Email *</Text>
                <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254} style={styles.input} />
                <Text style={styles.label}>Phone *</Text>
                <TextInput accessibilityLabel="Phone" value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad" maxLength={40} style={styles.input} />
                <Text style={styles.label}>City or location *</Text>
                <TextInput accessibilityLabel="City or location" value={location} onChangeText={setLocation} maxLength={200} style={styles.input} />
                <Text style={styles.label}>Home type *</Text>
                <View style={styles.chips}>
                  {homeTypes.map((type) => (
                    <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: homeType === type }} onPress={() => setHomeType(type)} style={[styles.chip, homeType === type && styles.selected]}>
                      <Text style={[styles.chipText, homeType === type && styles.selectedText]}>{type}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.label}>Previous pet experience</Text>
                <TextInput accessibilityLabel="Previous pet experience" value={experience} onChangeText={setExperience} multiline maxLength={2000} style={[styles.input, styles.multiline]} />
                <Text style={styles.label}>Anything else we should know?</Text>
                <TextInput accessibilityLabel="Additional information" value={message} onChangeText={setMessage} multiline maxLength={2000} style={[styles.input, styles.multiline]} />
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void submit()} style={[styles.submit, submitting && styles.disabled]}>
                  {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>Send adoption enquiry</Text>}
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: workspace.gutter, paddingBottom: 32 },
  form: { gap: 8, marginTop: 16, padding: 17, borderRadius: workspace.cardRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  label: { marginTop: 6, color: colors.ink, fontSize: 13, fontWeight: '800' },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.ink, fontSize: 14 },
  multiline: { minHeight: 68, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 99, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 },
  chipText: { color: colors.body, fontSize: 12, fontWeight: '700' },
  selected: { backgroundColor: colors.button, borderColor: colors.forest },
  selectedText: { color: colors.white },
  submit: { marginTop: 12, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.button },
  submitText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  error: { marginTop: 5, color: colors.red, fontSize: 13, lineHeight: 19 },
});
