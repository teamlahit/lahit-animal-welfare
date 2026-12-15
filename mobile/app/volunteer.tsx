import { friendlyError } from '../lib/friendly-error';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { usePublicForm } from '../components/publicForms';
import { useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../components/theme';
import { requestPublicApi } from '../lib/api';

const defaultActivities = [
  'Animal Rescue Operations',
  'Daily Feeding Drives',
  'Medical Assistance',
  'Adoption Events',
  'Community Awareness',
  'Foster Care',
];

export default function VolunteerApplicationScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const form = usePublicForm();
  const router = useRouter();
  const [activities, setActivities] = useState(defaultActivities);
  const [contact, setContact] = useState({ name: '', email: '', phone: '', location: '' });
  const [interests, setInterests] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    requestPublicApi<{ data?: { volunteerActivities?: string[] } }>('settings').then(({ data }) => {
      const options = [...new Set(data?.volunteerActivities?.filter((value) => typeof value === 'string' && value.trim()))];
      if (active && options.length) {
        setActivities(options);
        setInterests((selected) => selected.filter((activity) => options.includes(activity)));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function submit() {
    if (pending.current || submitted) return;
    const name = contact.name.trim();
    const email = contact.email.trim().toLowerCase();
    const phone = contact.phone.trim();
    const location = contact.location.trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, '').length < 5 || !location || !interests.length) {
      setError('Enter your contact details and choose at least one area of interest.');
      return;
    }

    pending.current = true;
    setSubmitting(true);
    setError('');
    try {
      const result = await requestPublicApi<{ success: boolean }>('volunteers', { name, email, phone, location, interest: interests, message: message.trim() });
      if (!result.success) throw new Error('Your application could not be sent. Please try again.');
      setSubmitted(true);
    } catch (cause) {
      setError(friendlyError(cause, 'Your application could not be sent. Please try again.'));
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Volunteer" backLabel="Back to home" onBack={back} />
      <KeyboardAvoidingView style={form.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView contentContainerStyle={form.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={workspaceHeading.title}>{submitted ? 'Application received' : 'Volunteer with LAHIT'}</Text>
          <Text style={workspaceHeading.subtitle}>{submitted
            ? 'The LAHIT team will review your application and contact you using the details you provided.'
            : 'Tell us how to reach you and where you’d like to help.'}</Text>
          {submitted ? (
            <Pressable accessibilityRole="button" onPress={back} style={form.button}>
              <Text style={form.buttonText}>Back to home</Text>
            </Pressable>
          ) : (
            <>
              <View style={form.card}>
                <Text accessibilityRole="header" style={form.cardTitle}>Contact details</Text>
                <Field label="Full name" value={contact.name} onChangeText={(name) => setContact({ ...contact, name })} autoComplete="name" maxLength={160} />
                <Field label="Email address" value={contact.email} onChangeText={(email) => setContact({ ...contact, email })} autoComplete="email" autoCapitalize="none" keyboardType="email-address" maxLength={254} />
                <Field label="Phone number" value={contact.phone} onChangeText={(phone) => setContact({ ...contact, phone })} autoComplete="tel" keyboardType="phone-pad" maxLength={40} />
                <Field label="City or locality" value={contact.location} onChangeText={(location) => setContact({ ...contact, location })} maxLength={200} />
              </View>
              <View style={form.card}>
                <Text accessibilityRole="header" style={form.cardTitle}>Where would you like to help?</Text>
                <Text style={form.copy}>Choose one or more.</Text>
                <View style={styles.choices}>
                  {activities.map((activity) => {
                    const checked = interests.includes(activity);
                    return (
                      <Pressable key={activity} accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setInterests((selected) => (
                        checked ? selected.filter((item) => item !== activity) : [...selected, activity]
                      ))} style={[styles.choice, checked && styles.checked]}>
                        <Text style={[styles.choiceText, checked && styles.checkedText]}>{activity}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={form.label}>Availability or experience (optional)</Text>
                <TextInput accessibilityLabel="Availability or experience" value={message} onChangeText={setMessage} multiline maxLength={2000} style={[form.input, form.multiline]} />
                {error ? <Text accessibilityRole="alert" style={form.error}>{error}</Text> : null}
                <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void submit()} style={[form.button, submitting && form.disabled]}>
                  {submitting ? <ActivityIndicator color={colors.white} accessibilityLabel="Sending application" /> : <Text style={form.buttonText}>Send application</Text>}
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, ...props }: React.ComponentProps<typeof TextInput> & { label: string }) {
  const form = usePublicForm();
  return (
    <>
      <Text style={form.label}>{label}</Text>
      <TextInput {...props} accessibilityLabel={label} style={form.input} />
    </>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { maxWidth: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSoft },
  checked: { borderColor: colors.forestDeep, backgroundColor: colors.button },
  choiceText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  checkedText: { color: colors.white },
});
