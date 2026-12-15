import { friendlyError } from '../lib/friendly-error';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import MemberAvatar from '../components/MemberAvatar';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { usePublicForm } from '../components/publicForms';
import { useValley, useScreenStyles, type, type Palette, makeWorkspaceHeading } from '../components/theme';
import { useSession, type MobileUser } from '../lib/session';

type DraftPhoto = { uri: string; base64: string } | null | undefined;

export default function ProfileEditScreen() {
  const { colors } = useValley();
  const styles = useScreenStyles(makeStyles);
  const form = usePublicForm();
  const router = useRouter();
  const { status, user } = useSession();

  useEffect(() => {
    if (status === 'signedOut') router.replace('/login');
  }, [router, status]);

  if (!user || status !== 'signedIn') {
    return <SafeAreaView style={form.page}><ActivityIndicator style={styles.loading} color={colors.forest} /></SafeAreaView>;
  }
  return <ProfileEditor key={user.id} profile={user} />;
}

function ProfileEditor({ profile }: { profile: MobileUser }) {
  const styles = useScreenStyles(makeStyles);
  const workspaceHeading = useScreenStyles(makeWorkspaceHeading);
  const form = usePublicForm();
  const router = useRouter();
  const { apiFetch, updateProfile } = useSession();
  const [name, setName] = useState(profile.name);
  const [photo, setPhoto] = useState<DraftPhoto>(undefined);
  const [busy, setBusy] = useState<'photo' | 'saving' | null>(null);
  const pending = useRef(false);
  const focused = useRef(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const displayName = name.trim().replace(/\s+/g, ' ');
  const changed = displayName !== profile.name || photo !== undefined;

  function backToProfile() {
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  }

  async function pickPhoto() {
    if (pending.current) return;
    pending.current = true;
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
      pending.current = false;
      setBusy(null);
    }
  }

  async function save() {
    if (pending.current || !changed) return;
    setError('');
    if (displayName.length < 2) {
      setError('Enter at least 2 characters for your display name.');
      return;
    }
    pending.current = true;
    setBusy('saving');
    try {
      const { data } = await apiFetch<{ data: MobileUser }>('me', {
        method: 'PATCH',
        body: JSON.stringify({ name: displayName, ...(photo === undefined ? {} : { avatarJpeg: photo?.base64 ?? null }) }),
      });
      updateProfile(data);
      if (focused.current) backToProfile();
    } catch (cause) {
      setError(friendlyError(cause, 'Could not save your profile.'));
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  const preview = photo === undefined ? profile.avatarUrl : photo?.uri;
  return (
    <SafeAreaView style={form.page}>
      <WorkspaceHeader title="Edit profile" backLabel="Back to profile" onBack={backToProfile} />
      <KeyboardAvoidingView style={form.flex} behavior={Platform.select({ android: 'height', ios: 'padding' })}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={form.content}>
          <Text style={workspaceHeading.subtitle}>Your display name and photo help teammates recognize you in chat.</Text>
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
            <TextInput accessibilityLabel="Display name" value={name} onChangeText={setName} editable={busy !== 'saving'} maxLength={80} autoCapitalize="words" autoComplete="name" style={form.input} returnKeyType="done" onSubmitEditing={() => void save()} />
            <Text style={[form.label, styles.address]}>Sign-in email</Text>
            <Text style={styles.email}>{profile.email}</Text>
            {error ? <Text accessibilityRole="alert" style={form.error}>{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={!!busy || !changed} onPress={() => void save()} style={[form.button, (!!busy || !changed) && form.disabled]}>
              <Text style={form.buttonText}>{busy === 'saving' ? 'Saving profile…' : 'Save profile'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  photoActions: { flex: 1 },
  photoButton: { minHeight: 44, justifyContent: 'center' },
  photoAction: { color: colors.forest, fontWeight: '800', fontSize: 14 },
  remove: { color: colors.red, fontWeight: '700', fontSize: 13 },
  address: { marginTop: 14 },
  email: { color: colors.body, fontSize: 14 },
  loading: { marginTop: 28 },
});
