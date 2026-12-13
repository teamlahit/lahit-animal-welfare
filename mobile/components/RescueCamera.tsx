import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Modal, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import RescueFrame from './RescueFrame';
import { colors } from './theme';
import { prepareEvidencePhoto } from '../lib/uploads';

type PreparedPhoto = Awaited<ReturnType<typeof prepareEvidencePhoto>>;

type Props = {
  includeBase64: boolean;
  onClose: () => void;
  onUsePhoto: (photo: PreparedPhoto) => string | undefined;
};

export default function RescueCamera({ includeBase64, onClose, onUsePhoto }: Props) {
  const camera = useRef<CameraView>(null);
  const prompted = useRef(false);
  const capturing = useRef(false);
  const returningFromSettings = useRef(false);
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<PreparedPhoto | null>(null);

  useEffect(() => {
    if (permission?.status !== 'undetermined' || prompted.current) return;
    prompted.current = true;
    void requestPermission().catch(() => setError('Camera access could not be requested.'));
  }, [permission?.status, requestPermission]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !returningFromSettings.current) return;
      returningFromSettings.current = false;
      void getPermission().catch(() => setError('Camera access is unavailable.'));
    });
    return () => listener.remove();
  }, [getPermission]);

  async function capture() {
    if (!camera.current || !ready || capturing.current) return;
    capturing.current = true;
    setBusy(true);
    setError('');
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8, exif: false });
      if (!photo?.uri) throw new Error();
      setPreview(await prepareEvidencePhoto(photo, includeBase64));
      setReady(false);
    } catch {
      setError('The photo could not be taken. Try again or continue without one.');
    } finally {
      capturing.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!capturing.current) onClose();
  }

  function usePhoto() {
    if (!preview) return;
    const problem = onUsePhoto(preview);
    if (problem) setError(problem);
    else close();
  }

  async function allowCamera() {
    setError('');
    try {
      if (permission?.canAskAgain) await requestPermission();
      else {
        returningFromSettings.current = true;
        await Linking.openSettings();
      }
    } catch {
      setError('Camera access is unavailable. You can still send a report.');
    }
  }

  const showingCamera = permission?.granted && !failed;

  return (
    <Modal visible onRequestClose={close} animationType="fade" presentationStyle="fullScreen">
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.page}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to rescue report" onPress={close} disabled={busy} style={styles.back}>
            <Text style={styles.backLabel}>‹</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{preview ? 'Review photo' : 'Add a photo'}</Text>
        </View>

        <View style={styles.preview}>
          {preview ? (
            <Image accessibilityLabel="Captured rescue photo" source={{ uri: preview.uri }} resizeMode="contain" style={styles.image} />
          ) : showingCamera ? (
            <>
              <CameraView
                ref={camera}
                facing="back"
                style={StyleSheet.absoluteFill}
                onCameraReady={() => setReady(true)}
                onMountError={() => { setFailed(true); setError('The camera is unavailable on this device.'); }}
              />
              <View pointerEvents="none" style={styles.frame}>
                <RescueFrame color={colors.rescueCream} />
              </View>
              <View style={styles.cameraControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take rescue photo"
                  disabled={!ready || busy}
                  onPress={() => void capture()}
                  style={[styles.shutter, (!ready || busy) && styles.disabled]}
                >
                  {busy ? <ActivityIndicator color={colors.rescueCream} /> : <View style={styles.shutterCenter} />}
                </Pressable>
              </View>
            </>
          ) : permission ? (
            <View style={styles.permission}>
              <Text style={styles.permissionText}>{failed ? 'You can add a photo from your library on the report.' : 'Allow camera access to take a rescue photo.'}</Text>
              {!failed ? (
                <Pressable accessibilityRole="button" onPress={() => void allowCamera()} style={styles.amberButton}>
                  <Text style={styles.amberLabel}>{permission.canAskAgain ? 'Allow camera' : 'Open settings'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : <ActivityIndicator color={colors.rescueAmber} accessibilityLabel="Loading camera" />}
        </View>

        <ScrollView style={styles.footer} contentContainerStyle={styles.footerContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.hint}>{preview ? 'Check that the animal and surroundings are visible.' : 'Keep a safe distance.'}</Text>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {preview ? (
            <>
              <Pressable accessibilityRole="button" onPress={usePhoto} style={styles.amberButton}>
                <Text style={styles.amberLabel}>Use this photo</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setPreview(null); setError(''); }} style={styles.skip}>
                <Text style={styles.skipLabel}>Retake photo</Text>
              </Pressable>
            </>
          ) : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.skip}>
            <Text style={styles.skipLabel}>Skip photo</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.rescueNight },
  header: { minHeight: 58, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 11 },
  back: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  backLabel: { color: colors.rescueCream, fontSize: 34, lineHeight: 38 },
  title: { flex: 1, color: colors.rescueCream, fontSize: 22, fontWeight: '900' },
  preview: { flex: 1, minHeight: 120, maxWidth: 650, width: '100%', alignSelf: 'center', justifyContent: 'center', backgroundColor: '#152f23', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  frame: { position: 'absolute', top: '19%', bottom: '26%', left: '19%', right: '19%' },
  cameraControls: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  shutter: { width: 62, height: 62, borderRadius: 31, borderWidth: 3, borderColor: colors.rescueCream, backgroundColor: colors.rescueNight, justifyContent: 'center', alignItems: 'center' },
  shutterCenter: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.rescueCream },
  disabled: { opacity: 0.55 },
  permission: { padding: 20, alignItems: 'center', gap: 12 },
  permissionText: { color: colors.rescueCream, textAlign: 'center', fontSize: 15 },
  footer: { flexGrow: 0, maxHeight: '45%', width: '100%', maxWidth: 650, alignSelf: 'center' },
  footerContent: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 8, gap: 4 },
  hint: { marginBottom: 4, color: colors.rescueCream, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  error: { marginVertical: 5, color: '#ffc2a4', fontSize: 14, textAlign: 'center' },
  amberButton: { minHeight: 49, padding: 10, justifyContent: 'center', alignItems: 'center', borderRadius: 13, backgroundColor: colors.rescueAmber },
  amberLabel: { color: colors.rescueNight, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  skip: { minHeight: 44, padding: 7, justifyContent: 'center', alignItems: 'center' },
  skipLabel: { color: colors.rescueCream, fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
