import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import BottomNav from '../components/BottomNav';
import RescueCamera from '../components/RescueCamera';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { colors, workspace, workspaceHeading } from '../components/theme';
import { requestPublicApi } from '../lib/api';
import { useSession } from '../lib/session';
import { EvidencePhoto, uploadEvidence } from '../lib/uploads';

const animalTypes = ['Dog', 'Cat', 'Cow', 'Bird', 'Other'];
const MAX_GUEST_IMAGE_LENGTH = 2_000_000;
const supportedPhotoData = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function coordinate(value: string, min: number, max: number) {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

function createUuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export default function ReportRescueScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const router = useRouter();
  const { photo: photoEntry } = useLocalSearchParams<{ photo?: string }>();
  const [cameraOpen, setCameraOpen] = useState(photoEntry === 'camera');
  const { apiFetch, status, user } = useSession();
  const isGuest = status === 'signedOut';
  const [animalType, setAnimalType] = useState('Dog');
  const [reporterName, setReporterName] = useState(user?.name || '');
  const [reporterEmail, setReporterEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [photo, setPhoto] = useState<(EvidencePhoto & { publicImage?: string }) | null>(null);
  const [uploadedAssetId, setUploadedAssetId] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState('');
  const pending = useRef(false);
  const submissionKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const draftId = useRef(createUuid());

  function acceptPhoto(selected: EvidencePhoto & { base64?: string | null }) {
    let publicImage: string | undefined;
    if (isGuest) {
      if (!selected.base64) return 'Choose another photo, or send the report without one.';
      publicImage = selected.base64.startsWith('data:') ? selected.base64 : `data:image/jpeg;base64,${selected.base64}`;
      if (publicImage.length > MAX_GUEST_IMAGE_LENGTH) return 'Choose a smaller photo, or send the report without one.';
      if (!supportedPhotoData.test(publicImage)) return 'Choose a JPG, PNG, or WebP photo.';
    }
    if (!isGuest && selected.fileSize && selected.fileSize > 8 * 1024 * 1024) {
      return 'Choose a photo smaller than 8 MB.';
    }
    setPhoto({ uri: selected.uri, fileName: selected.fileName, mimeType: selected.mimeType, fileSize: selected.fileSize, publicImage });
    setUploadedAssetId(null);
    submissionKey.current = null;
    setError('');
  }

  async function choosePhoto() {
    if (photoBusy || submitting) return;
    setError('');
    setPhotoBusy(true);
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError('Allow photo access to choose a rescue photo.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: isGuest ? 0.6 : 0.78, exif: false, base64: isGuest });
      const selected = result.canceled ? undefined : result.assets?.[0];
      if (selected) setError(acceptPhoto(selected) || '');
    } catch {
      setError('Could not open the photo picker. You can still send the report without a photo.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function requestCurrentLocation() {
    if (locationBusy) return;
    setLocationBusy(true);
    setLocationMessage('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationMessage('Location permission was not granted. Add a landmark or enter coordinates manually.');
        return;
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLatitude(current.coords.latitude.toFixed(6));
      setLongitude(current.coords.longitude.toFixed(6));
      setLocationMessage('Current location added. Check the landmark before sending.');
    } catch {
      setLocationMessage('Could not get a location fix. Enter coordinates manually or continue with the landmark.');
    } finally {
      setLocationBusy(false);
    }
  }

  function removePhoto() {
    setPhoto(null);
    setUploadedAssetId(null);
    draftId.current = createUuid();
    submissionKey.current = null;
  }

  async function submit() {
    if (pending.current || status === 'loading') return;
    setError('');
    if (!reporterName.trim() || phone.replace(/\D/g, '').length < 5 || location.trim().length < 3 || description.trim().length < 5) {
      setError('Add your name, callback phone, a landmark, and a clear description.');
      return;
    }
    const email = reporterEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email address, or leave it blank.');
      return;
    }
    const lat = coordinate(latitude, -90, 90);
    const lon = coordinate(longitude, -180, 180);
    if (!isGuest && (lat === undefined || lon === undefined || ((lat === null) !== (lon === null)))) {
      setError('Enter both latitude and longitude within their valid ranges, or leave both blank.');
      return;
    }

    pending.current = true;
    setSubmitting(true);
    try {
      const details = {
        animalType,
        reporterName: reporterName.trim(),
        reporterEmail: email,
        phone: phone.trim(),
        location: location.trim(),
        description: description.trim(),
      };
      if (isGuest) {
        const guestPayload = {
          ...details,
          ...(photo?.publicImage ? { image: photo.publicImage } : {}),
        };
        const fingerprint = JSON.stringify(guestPayload);
        if (submissionKey.current?.fingerprint !== fingerprint) {
          submissionKey.current = { fingerprint, key: createUuid() };
        }
        const response = await requestPublicApi<{ data: { _id: string } }>('rescue-reports', guestPayload, {
          'Idempotency-Key': submissionKey.current.key,
        });
        if (!response?.data?._id) throw new Error('The LAHIT server did not confirm the report. Your details are still here.');
        setReference(response.data._id);
        return;
      }

      let assetId = uploadedAssetId;
      if (photo && !assetId) {
        setPhotoBusy(true);
        assetId = await uploadEvidence(apiFetch, photo, { purpose: 'report_evidence', draftId: draftId.current });
        setUploadedAssetId(assetId);
      }
      const payload = {
        ...details,
        ...(typeof lat === 'number' && typeof lon === 'number' ? { locationCoordinates: { type: 'Point', coordinates: [lon, lat] } } : {}),
        ...(photo ? { draftId: draftId.current, assetIds: assetId ? [assetId] : [] } : {}),
      };
      const fingerprint = JSON.stringify(payload);
      if (submissionKey.current?.fingerprint !== fingerprint) {
        submissionKey.current = { fingerprint, key: createUuid() };
      }
      const response = await apiFetch<{ success: boolean; data: { id: string } }>('reports', {
        method: 'POST',
        headers: { 'Idempotency-Key': submissionKey.current.key },
        body: JSON.stringify(payload),
      });
      if (!response?.success || !response.data?.id) throw new Error('The LAHIT server did not confirm the report. Your details are still here.');
      submissionKey.current = null;
      router.replace({ pathname: '/cases/[id]', params: { id: response.data.id } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The report could not be sent. Your details are still here.');
    } finally {
      pending.current = false;
      setSubmitting(false);
      setPhotoBusy(false);
    }
  }

  function closeReport() {
    if (pending.current) return;
    if (router.canGoBack()) router.back();
    else router.replace(isGuest ? '/' : '/cases');
  }

  if (reference) {
    return (
      <SafeAreaView style={styles.page}>
        <WorkspaceHeader />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.formCard}>
            <Text accessibilityRole="header" style={workspaceHeading.title}>Rescue report received</Text>
            <Text style={workspaceHeading.subtitle}>Save this reference if you need to contact LAHIT about your report.</Text>
            <Text selectable style={styles.reference}>{reference}</Text>
            <Text style={workspaceHeading.subtitle}>For urgent veterinary help, call 1962.</Text>
            <Pressable accessibilityRole="button" style={styles.submitButton} onPress={() => router.replace('/')}>
              <Text style={styles.submitText}>Back to home</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      {cameraOpen && status !== 'loading' ? (
        <RescueCamera
          includeBase64={isGuest}
          onClose={() => setCameraOpen(false)}
          onUsePhoto={(picture) => acceptPhoto({ ...picture, mimeType: picture.uri.match(/^data:(image\/[^;,]+)[;,]/)?.[1] || 'image/jpeg' })}
        />
      ) : null}
      {isGuest ? <WorkspaceHeader title="Rescue report" backLabel="Back to home" onBack={closeReport} /> : <WorkspaceHeader />}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, isWide && styles.contentWide]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={workspaceHeading.eyebrow}>RESCUE INTAKE</Text>
            <Text accessibilityRole="header" style={workspaceHeading.title}>Report an animal in need</Text>
            <Text style={workspaceHeading.subtitle}>Share a clear landmark and callback number so the LAHIT team can review the report.</Text>
          </View>

          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Urgent veterinary help?</Text>
            <Text style={styles.noticeBody}>Call 1962 first. Submitting this report does not guarantee an immediate response.</Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.requiredHint}>* Required to send this report</Text>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Rescue details</Text>
              <Text style={styles.sectionHint}>Tell us what is happening and where.</Text>
            </View>
            <Text style={styles.label}>Animal type *</Text>
            <View style={styles.chipRow}>
              {animalTypes.map((type) => (
                <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: animalType === type }} onPress={() => setAnimalType(type)} style={[styles.chip, animalType === type && styles.chipSelected]}>
                  <Text style={[styles.chipText, animalType === type && styles.chipTextSelected]}>{type}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Landmark or exact location *</Text>
            <TextInput accessibilityLabel="Landmark or exact location" value={location} onChangeText={setLocation} maxLength={500} placeholder="Area, street, nearby shop, or a Maps link" placeholderTextColor={colors.muted} style={styles.input} />

            {status === 'signedIn' ? <>
              <Text style={styles.label}>Coordinates (optional)</Text>
              <View style={styles.coordinateRow}>
                <TextInput accessibilityLabel="Latitude" value={latitude} onChangeText={setLatitude} keyboardType="decimal-pad" maxLength={16} placeholder="Latitude" placeholderTextColor={colors.muted} style={[styles.input, styles.coordinateInput]} />
                <TextInput accessibilityLabel="Longitude" value={longitude} onChangeText={setLongitude} keyboardType="decimal-pad" maxLength={16} placeholder="Longitude" placeholderTextColor={colors.muted} style={[styles.input, styles.coordinateInput]} />
              </View>
              <Text style={styles.helper}>If you have the coordinates, enter both. The landmark is still required.</Text>
              <Pressable accessibilityRole="button" disabled={locationBusy || submitting} onPress={() => void requestCurrentLocation()} style={[styles.locationButton, (locationBusy || submitting) && styles.buttonMuted]}>
                {locationBusy ? <ActivityIndicator size="small" color={colors.forest} /> : <Text style={styles.locationButtonText}>◎  Use current location</Text>}
              </Pressable>
              {locationMessage ? <Text accessibilityRole="alert" style={styles.helper}>{locationMessage}</Text> : null}
            </> : null}

            <Text style={styles.label}>What happened? *</Text>
            <TextInput accessibilityLabel="What happened?" value={description} onChangeText={setDescription} multiline maxLength={5000} placeholder="Describe the animal’s condition and what help is needed." placeholderTextColor={colors.muted} style={[styles.input, styles.descriptionInput]} />

            <View style={styles.sectionDivider} />
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Your contact details</Text>
              <Text style={styles.sectionHint}>The team may need to reach you about this report.</Text>
            </View>
            <Text style={styles.label}>Your name *</Text>
            <TextInput accessibilityLabel="Your name" value={reporterName} onChangeText={setReporterName} autoCapitalize="words" autoComplete="name" maxLength={160} placeholder="Name for the rescue team" placeholderTextColor={colors.muted} style={styles.input} />

            <Text style={styles.label}>Callback phone *</Text>
            <TextInput accessibilityLabel="Callback phone" value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad" maxLength={40} placeholder="Phone number the team can call" placeholderTextColor={colors.muted} style={styles.input} />

            <Text style={styles.label}>Email <Text style={styles.optionalLabel}>OPTIONAL</Text></Text>
            <TextInput accessibilityLabel="Email (optional)" value={reporterEmail} onChangeText={setReporterEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} placeholder="you@example.com" placeholderTextColor={colors.muted} style={styles.input} />

            <View style={styles.sectionDivider} />
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Add a photo</Text>
              <Text style={styles.sectionHint}>Optional, but a clear photo can help the team assess the situation.</Text>
            </View>
            <View style={styles.photoActions}>
              <Pressable accessibilityRole="button" disabled={photoBusy || submitting} onPress={() => setCameraOpen(true)} style={[styles.photoButton, (photoBusy || submitting) && styles.buttonMuted]}>
                <Text style={styles.photoButtonText}>Take photo</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={photoBusy || submitting} onPress={() => void choosePhoto()} style={[styles.photoButton, (photoBusy || submitting) && styles.buttonMuted]}>
                <Text style={styles.photoButtonText}>Choose photo</Text>
              </Pressable>
            </View>
            {photo ? (
              <View style={styles.photoPreview}>
                <Image accessibilityLabel="Selected rescue photo preview" source={{ uri: photo.uri }} style={styles.photoThumbnail} />
                <View style={styles.photoCopy}>
                  <Text numberOfLines={1} style={styles.photoName}>{photo.fileName || 'Rescue photo'}</Text>
                  <Text style={styles.helper}>{uploadedAssetId ? 'Photo ready to attach' : 'Uploads securely when you send the report'}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" disabled={submitting || photoBusy} onPress={removePhoto} style={styles.removePhotoButton}>
                  <Text style={styles.removePhotoText}>Remove</Text>
                </Pressable>
              </View>
            ) : null}

            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            <Pressable accessibilityRole="button" disabled={submitting || photoBusy || status === 'loading'} onPress={() => void submit()} style={({ pressed }) => [styles.submitButton, pressed && styles.submitPressed, (submitting || photoBusy) && styles.submitDisabled]}>
              {submitting || photoBusy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>Send rescue report</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={submitting} onPress={closeReport} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
          <Text style={styles.footer}>LAHIT Animal Welfare Group</Text>
        </ScrollView>
      </KeyboardAvoidingView>
      {status === 'signedIn' ? <BottomNav active="report" /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: workspace.gutter, paddingTop: workspace.topSpacing, paddingBottom: 32 },
  contentWide: { maxWidth: 820, paddingHorizontal: 30, paddingTop: 30, paddingBottom: 44 },
  heading: { marginBottom: 16 },
  notice: { marginBottom: 14, padding: 14, borderWidth: 1, borderColor: '#ead3c5', borderRadius: 16, backgroundColor: '#fff8f2' },
  noticeTitle: { color: '#8d5239', fontSize: 12, fontWeight: '900' },
  noticeBody: { marginTop: 4, color: colors.body, fontSize: 11, lineHeight: 17 },
  formCard: { padding: 20, borderWidth: 1, borderColor: colors.border, borderRadius: workspace.cardRadius, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.025, shadowRadius: 9, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  requiredHint: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  sectionHeading: { marginTop: 16 },
  reference: { marginTop: 16, color: colors.ink, fontSize: 14, fontWeight: '800' },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  sectionHint: { marginTop: 3, color: colors.muted, fontSize: 12, lineHeight: 18 },
  sectionDivider: { height: StyleSheet.hairlineWidth, marginTop: 21, backgroundColor: colors.border },
  label: { marginTop: 15, marginBottom: 7, color: colors.ink, fontSize: 11, fontWeight: '900' },
  optionalLabel: { color: colors.muted, fontSize: 8, fontWeight: '800', letterSpacing: 0.5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border, borderRadius: 99, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  chipText: { color: colors.body, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: colors.white },
  input: { minHeight: 48, paddingHorizontal: 13, paddingVertical: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fbfcfa', color: colors.ink, fontSize: 13 },
  coordinateRow: { flexDirection: 'row', gap: 9 },
  coordinateInput: { flex: 1, minWidth: 0 },
  helper: { marginTop: 6, color: colors.muted, fontSize: 10, lineHeight: 15 },
  locationButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.forest, borderRadius: 13 },
  locationButtonText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  photoActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  photoButton: { minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.forest, borderRadius: 13, backgroundColor: colors.surface },
  photoButtonText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  photoPreview: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: '#fbfcfa' },
  photoThumbnail: { width: 58, height: 58, borderRadius: 10, backgroundColor: colors.border },
  photoCopy: { flex: 1, minWidth: 0 },
  photoName: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  removePhotoButton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 6 },
  removePhotoText: { color: colors.red, fontSize: 10, fontWeight: '800' },
  buttonMuted: { opacity: 0.55 },
  descriptionInput: { minHeight: 116, textAlignVertical: 'top', lineHeight: 19 },
  error: { marginTop: 13, color: colors.red, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  submitButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 18, borderRadius: 14, backgroundColor: colors.forest },
  submitPressed: { backgroundColor: colors.forestDeep },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  cancelButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  cancelText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  footer: { marginTop: 18, color: colors.muted, fontSize: 10, textAlign: 'center' },
});
