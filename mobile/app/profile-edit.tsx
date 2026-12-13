import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import MemberAvatar from '../components/MemberAvatar';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { publicForm as form } from '../components/publicForms';
import { colors, workspaceHeading } from '../components/theme';
import { useSession, type MobileUser } from '../lib/session';

type DraftPhoto = { uri: string; base64: string } | null | undefined;

export default function ProfileEditScreen() {
  const router = useRouter();
  const { status, user, apiFetch, updateProfile } = useSession();
  const [name, setName] = useState('');
  const [startingName, setStartingName] = useState('');
  const [originalPhoto, setOriginalPhoto] = useState<string | null>(null);
  const [photo, setPhoto] = useState<DraftPhoto>(undefined);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<'loading' | 'photo' | 'saving' | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setBusy('loading');
    setError('');
    try {
      const { data } = await apiFetch<{ data: MobileUser }>('me');
      setName(data.name);
      setStartingName(data.name);
      setOriginalPhoto(data.avatarUrl ?? null);
      setLoaded(true);
    } catch {
      setError('Could not load your profile.');
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
    if (status === 'signedIn') void load();
  }, [status, user?.id]);

  async function pickPhoto() {
    if (busy) return;
    setBusy('photo');
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: Platform.OS !== 'web', aspect: [1, 1], exif: false,
      });
      const image = result.canceled ? null : result.assets?.[0];
      if (!image) return;
      const context = ImageManipulator.manipulate(image.uri);
      const size = Math.min(image.width, image.height);
      if (image.width !== image.height) {
        context.crop({ originX: Math.floor((image.width - size) / 2), originY: Math.floor((image.height - size) / 2), width: size, height: size });
      }
      context.resize({ width: 256 });
      const rendered = await context.renderAsync();
      const next = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      if (!next.base64 || next.base64.length > 135_000) throw new Error();
      setPhoto({ uri: next.uri, base64: next.base64 });
    } catch {
      setError('Could not prepare that photo. Choose another image.');
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (busy || !loaded) return;
    setError('');
    if (name.trim().length < 2) {
      setError('Enter at least 2 characters for your display name.');
      return;
    }
    setBusy('saving');
    try {
      const { data } = await apiFetch<{ data: MobileUser }>('me', {
        method: 'PATCH',
        body: JSON.stringify({ name, ...(photo === undefined ? {} : { avatarJpeg: photo?.base64 ?? null }) }),
      });
      updateProfile(data);
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setBusy(null);
    }
  }

  const preview = photo === undefined ? originalPhoto : photo?.uri;
  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Edit profile" backLabel="Back to profile" onBack={() => router.canGoBack() ? router.back() : router.replace('/profile')} />
      <KeyboardAvoidingView style={form.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={form.content}>
          <Text style={workspaceHeading.subtitle}>Your display name and photo help teammates recognize you in chat.</Text>
          {loaded ? (
            <View style={form.card}>
              <View style={styles.photoRow}>
                <MemberAvatar name={name} uri={preview} size={80} />
                <View style={styles.photoActions}>
                  <Pressable accessibilityRole="button" onPress={() => void pickPhoto()} disabled={!!busy} style={styles.photoButton}>
                    <Text style={styles.photoAction}>{busy === 'photo' ? 'Preparing photo…' : preview ? 'Change photo' : 'Add profile photo'}</Text>
                  </Pressable>
                  {preview ? <Pressable accessibilityRole="button" style={styles.photoButton} disabled={!!busy} onPress={() => setPhoto(null)}><Text style={styles.remove}>Remove photo</Text></Pressable> : null}
                </View>
              </View>
              <Text style={form.label}>Display name</Text>
              <TextInput accessibilityLabel="Display name" value={name} onChangeText={setName} maxLength={80} autoCapitalize="words" autoComplete="name" style={form.input} returnKeyType="done" onSubmitEditing={() => void save()} />
              <Text style={[form.label, styles.address]}>Sign-in email</Text>
              <Text style={styles.email}>{user?.email}</Text>
              {error ? <Text accessibilityRole="alert" style={form.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={!!busy || (name === startingName && photo === undefined)} onPress={() => void save()} style={[form.button, (!!busy || (name === startingName && photo === undefined)) && form.disabled]}>
                {busy === 'saving' ? <ActivityIndicator color={colors.white} /> : <Text style={form.buttonText}>Save profile</Text>}
              </Pressable>
            </View>
          ) : error ? (
            <View style={form.card}><Text accessibilityRole="alert" style={form.error}>{error}</Text><Pressable accessibilityRole="button" style={form.button} onPress={() => void load()}><Text style={form.buttonText}>Try again</Text></Pressable></View>
          ) : <ActivityIndicator style={styles.loading} color={colors.forest} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  photoActions: { flex: 1 },
  photoButton: { minHeight: 44, justifyContent: 'center' },
  photoAction: { color: colors.forest, fontWeight: '800', fontSize: 14 },
  remove: { color: colors.red, fontWeight: '700', fontSize: 13 },
  address: { marginTop: 14 },
  email: { color: colors.body, fontSize: 14 },
  loading: { marginTop: 28 },
});
