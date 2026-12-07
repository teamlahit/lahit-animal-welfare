import { useCallback, useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  ActivityIndicator,
  Image,
  Linking,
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
import BrandLockup from '../../components/BrandLockup';
import StatusBadge from '../../components/StatusBadge';
import { colors } from '../../components/theme';
import { useSession } from '../../lib/session';
import { EvidencePhoto, uploadEvidence } from '../../lib/uploads';

type ReportDetail = {
  id: string;
  animalType: string;
  status: string;
  location: string;
  description: string;
  revision: number;
  allowedActions: string[];
  locationCoordinates?: { type: 'Point'; coordinates: [number, number] };
  assignment?: { id: string; volunteerUserId: string; status: string; offeredAt: string; respondedAt?: string | null } | null;
  assignedVolunteerId?: string | null;
  duplicateOf?: string | null;
  createdAt: string;
  updatedAt: string;
  reporter?: { name: string; email?: string; phone?: string };
  evidenceImages?: { id: string; url: string; expiresIn: number }[];
};

type CaseActivity = { id: string; type: string; actorName: string; note?: string; reason?: string; milestone?: string; evidenceImages?: { id: string; url: string; expiresIn: number }[]; createdAt: string };
type VolunteerOption = { userId: string; name: string; email: string };

function createUuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function formatDate(value?: string) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function CaseDetailScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { apiFetch, status, user } = useSession();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [activity, setActivity] = useState<CaseActivity[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [contactError, setContactError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [showAssignees, setShowAssignees] = useState(false);
  const [showDismissForm, setShowDismissForm] = useState(false);
  const [showDuplicateForm, setShowDuplicateForm] = useState(false);
  const [canonicalReportId, setCanonicalReportId] = useState('');
  const [canonicalOptions, setCanonicalOptions] = useState<ReportDetail[]>([]);
  const [duplicateReason, setDuplicateReason] = useState('');
  const [dismissReason, setDismissReason] = useState('');
  const [note, setNote] = useState('');
  const [milestone, setMilestone] = useState('');
  const [updatePhoto, setUpdatePhoto] = useState<EvidencePhoto | null>(null);
  const [uploadedUpdateAssetId, setUploadedUpdateAssetId] = useState<string | null>(null);
  const updateKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateError, setUpdateError] = useState('');

  const loadReport = useCallback(async () => {
    if (!id) {
      setError('This case link is invalid. Return to the case list and open it again.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ success: boolean; data: ReportDetail }>(`reports/${encodeURIComponent(id)}`);
      setReport(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this case. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, id]);

  const loadActivity = useCallback(async () => {
    if (!id) return;
    try {
      const response = await apiFetch<{ success: boolean; data: CaseActivity[] }>(`reports/${encodeURIComponent(id)}/activity`);
      setActivity(response.data || []);
    } catch {
      setActivity([]);
    }
  }, [apiFetch, id]);

  useEffect(() => {
    if (status === 'signedIn') void loadReport();
    if (status === 'signedOut') router.replace('/login');
  }, [loadReport, router, status]);

  useEffect(() => {
    if (status === 'signedIn' && report?.id) void loadActivity();
  }, [loadActivity, report?.id, status]);

  async function performAction(action: string, extra: Record<string, unknown> = {}) {
    if (!report || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      const response = await apiFetch<{ success: boolean; data: ReportDetail }>(`reports/${encodeURIComponent(report.id)}/actions`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          expectedRevision: report.revision ?? 0,
          ...(action === 'accept' || action === 'decline' ? { assignmentId: report.assignment?.id } : {}),
          ...extra,
        }),
      });
      setReport(response.data);
      setShowAssignees(false);
      setShowDismissForm(false);
      setShowDuplicateForm(false);
      setCanonicalReportId('');
      setDuplicateReason('');
      setDismissReason('');
      await loadActivity();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not update this case.');
      await loadReport();
      await loadActivity();
    } finally {
      setActionBusy(false);
    }
  }

  async function loadEligibleVolunteers() {
    setActionError('');
    try {
      const response = await apiFetch<{ success: boolean; data: VolunteerOption[] }>('volunteers?view=eligible');
      setVolunteers(response.data || []);
      setShowAssignees(true);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not load approved volunteers.');
    }
  }

  async function loadCanonicalCases() {
    setActionError('');
    try {
      const response = await apiFetch<{ success: boolean; data: ReportDetail[] }>('reports?limit=100');
      setCanonicalOptions((response.data || []).filter((candidate) => candidate.id !== report?.id && candidate.status !== 'duplicate'));
      setShowDuplicateForm(true);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not load other rescue cases.');
    }
  }

  function confirmAction(action: string, title: string, message: string) {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: title, style: action === 'dismiss' ? 'destructive' : 'default', onPress: () => void performAction(action) },
    ]);
  }

  async function chooseUpdatePhoto(camera: boolean) {
    if (updateBusy) return;
    setUpdateError('');
    try {
      const permission = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setUpdateError(camera ? 'Allow camera access to take a progress photo.' : 'Allow photo access to choose a progress photo.');
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.78, exif: false })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.78, exif: false });
      if (result.canceled || !result.assets?.[0]) return;
      const selected = result.assets[0];
      if (selected.fileSize && selected.fileSize > 8 * 1024 * 1024) {
        setUpdateError('Choose a photo smaller than 8 MB.');
        return;
      }
      setUpdatePhoto({ uri: selected.uri, fileName: selected.fileName, mimeType: selected.mimeType, fileSize: selected.fileSize });
      setUploadedUpdateAssetId(null);
      updateKey.current = null;
    } catch {
      setUpdateError('Could not open the photo picker. You can post the update without a photo.');
    }
  }

  function removeUpdatePhoto() {
    setUpdatePhoto(null);
    setUploadedUpdateAssetId(null);
    updateKey.current = null;
  }

  async function saveUpdate() {
    if (!report || updateBusy || (!note.trim() && !milestone && !updatePhoto)) return;
    setUpdateBusy(true);
    setUpdateError('');
    try {
      let assetId = uploadedUpdateAssetId;
      if (updatePhoto && !assetId) {
        if (!report.assignment?.id && user?.role === 'volunteer') {
          throw new Error('This assignment is no longer active. Refresh the case before posting a photo.');
        }
        assetId = await uploadEvidence(apiFetch, updatePhoto, {
          purpose: 'case_update',
          reportId: report.id,
          assignmentId: report.assignment?.id || '',
        });
        setUploadedUpdateAssetId(assetId);
      }
      const payload = {
        expectedRevision: report.revision ?? 0,
        note: note.trim(),
        ...(milestone ? { milestone } : {}),
        ...(assetId ? { assetIds: [assetId] } : {}),
      };
      const fingerprint = JSON.stringify(payload);
      if (updateKey.current?.fingerprint !== fingerprint) {
        updateKey.current = { fingerprint, key: createUuid() };
      }
      await apiFetch(`reports/${encodeURIComponent(report.id)}/updates`, {
        method: 'POST',
        headers: { 'Idempotency-Key': updateKey.current.key },
        body: JSON.stringify(payload),
      });
      setNote('');
      setMilestone('');
      setUpdatePhoto(null);
      setUploadedUpdateAssetId(null);
      updateKey.current = null;
      await loadReport();
      await loadActivity();
    } catch (cause) {
      setUpdateError(cause instanceof Error ? cause.message : 'Could not save this update. Your text is still here.');
    } finally {
      setUpdateBusy(false);
    }
  }

  async function openContact(url: string) {
    setContactError('');
    try {
      await Linking.openURL(url);
    } catch {
      setContactError('This contact action is not available on this device.');
    }
  }

  async function openDirections() {
    if (!report?.locationCoordinates) return;
    const [longitude, latitude] = report.locationCoordinates.coordinates;
    await openContact(`geo:${latitude},${longitude}?q=${latitude},${longitude}`);
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.backText}>Cases</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.topTitle}>CASE DETAILS</Text>
        <BrandLockup compact markOnly />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.forest} />
          <Text style={styles.centerText}>Opening case…</Text>
        </View>
      ) : error ? (
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <View style={styles.errorIcon}><Text style={styles.errorIconText}>!</Text></View>
            <Text style={styles.stateTitle}>Case unavailable</Text>
            <Text style={styles.stateBody}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void loadReport()} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Try again</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Back to cases</Text>
            </Pressable>
          </View>
        </View>
      ) : report ? (
        <ScrollView contentContainerStyle={[styles.content, isWide && styles.contentWide]} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.caseLabel}><View style={styles.caseDot} /><Text style={styles.eyebrow}>RESCUE REPORT</Text></View>
              <StatusBadge status={report.status} />
            </View>
            <Text style={styles.heroTitle}>{report.animalType || 'Animal'} rescue</Text>
            <Text style={styles.caseReference}>CASE · {report.id.slice(-6).toUpperCase()}</Text>
            {report.duplicateOf ? <Text style={styles.assignmentSummary}>Linked to original case {report.duplicateOf.slice(-6).toUpperCase()}</Text> : null}
            <View style={styles.locationPanel}>
              <Text style={styles.locationEyebrow}>REPORTED LOCATION</Text>
              <Text style={styles.locationValue}>{report.location || 'Location not provided'}</Text>
              {report.locationCoordinates ? (
                <Pressable accessibilityRole="button" onPress={() => void openDirections()} style={styles.directionsButton}>
                  <Text style={styles.directionsText}>Open directions ›</Text>
                </Pressable>
              ) : null}
            </View>
            {report.assignment ? (
              <Text style={styles.assignmentSummary}>
                {report.assignment.status === 'offered' ? 'Volunteer response pending' : `Assignment ${report.assignment.status}`}
              </Text>
            ) : null}
          </View>
          {report.allowedActions?.length ? (
            <View style={styles.infoCard}>
              <Text style={styles.sectionEyebrow}>NEXT STEP</Text>
              <Text style={styles.sectionTitle}>{user?.role === 'volunteer' ? 'Respond to this case' : 'Manage this case'}</Text>
              {actionError ? <Text accessibilityRole="alert" style={styles.actionError}>{actionError}</Text> : null}
              <View style={styles.actionButtons}>
                {report.allowedActions.includes('accept') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => confirmAction('accept', 'Accept this case?', 'This case will move into your active assignments.')} style={[styles.primaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.primaryButtonText}>{actionBusy ? 'Saving…' : 'Accept case'}</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('decline') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => confirmAction('decline', 'Decline this case?', 'It will return to the admin inbox for reassignment.')} style={[styles.secondaryButton, styles.inlineActionButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.secondaryButtonText}>Decline</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('start_review') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => void performAction('start_review')} style={[styles.primaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.primaryButtonText}>Start review</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('assign') || report.allowedActions.includes('reassign') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => void loadEligibleVolunteers()} style={[styles.secondaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.secondaryButtonText}>{report.allowedActions.includes('reassign') ? 'Reassign volunteer' : 'Assign volunteer'}</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('resolve') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => confirmAction('resolve', 'Resolve this case?', 'The case will be closed and removed from active work.')} style={[styles.primaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.primaryButtonText}>Mark resolved</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('dismiss') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => setShowDismissForm((visible) => !visible)} style={[styles.secondaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.secondaryButtonText}>{showDismissForm ? 'Cancel dismissal' : 'Dismiss case'}</Text>
                  </Pressable>
                ) : null}
                {report.allowedActions.includes('link_duplicate') ? (
                  <Pressable accessibilityRole="button" disabled={actionBusy} onPress={() => showDuplicateForm ? setShowDuplicateForm(false) : void loadCanonicalCases()} style={[styles.secondaryButton, actionBusy && styles.buttonDisabled]}>
                    <Text style={styles.secondaryButtonText}>{showDuplicateForm ? 'Cancel duplicate link' : 'Link duplicate report'}</Text>
                  </Pressable>
                ) : null}
              </View>

              {showAssignees ? (
                <View style={styles.assigneeList}>
                  <Text style={styles.formLabel}>Choose an approved volunteer</Text>
                  {volunteers.length ? volunteers.map((volunteer) => (
                    <Pressable
                      key={volunteer.userId}
                      accessibilityRole="button"
                      disabled={actionBusy || volunteer.userId === report.assignment?.volunteerUserId}
                      onPress={() => void performAction(report.allowedActions.includes('reassign') ? 'reassign' : 'assign', { volunteerUserId: volunteer.userId })}
                      style={({ pressed }) => [styles.volunteerOption, pressed && styles.volunteerOptionPressed]}
                    >
                      <Text style={styles.volunteerName}>{volunteer.name}</Text>
                      <Text style={styles.volunteerEmail}>{volunteer.email}</Text>
                    </Pressable>
                  )) : <Text style={styles.formHint}>No active approved volunteers are available.</Text>}
                </View>
              ) : null}

              {showDismissForm ? (
                <View style={styles.formBlock}>
                  <Text style={styles.formLabel}>Why is this case being dismissed?</Text>
                  <TextInput value={dismissReason} onChangeText={setDismissReason} multiline maxLength={1000} placeholder="Add a short reason" placeholderTextColor={colors.muted} style={styles.textInput} />
                  <Pressable accessibilityRole="button" disabled={actionBusy || dismissReason.trim().length < 3} onPress={() => void performAction('dismiss', { reason: dismissReason.trim() })} style={[styles.primaryButton, (actionBusy || dismissReason.trim().length < 3) && styles.buttonDisabled]}>
                    <Text style={styles.primaryButtonText}>{actionBusy ? 'Saving…' : 'Confirm dismissal'}</Text>
                  </Pressable>
                </View>
              ) : null}

              {showDuplicateForm ? (
                <View style={styles.formBlock}>
                  <Text style={styles.formLabel}>Choose the original case</Text>
                  {canonicalOptions.length ? canonicalOptions.map((candidate) => (
                    <Pressable
                      key={candidate.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: canonicalReportId === candidate.id }}
                      onPress={() => setCanonicalReportId(candidate.id)}
                      style={[styles.duplicateOption, canonicalReportId === candidate.id && styles.duplicateOptionSelected]}
                    >
                      <Text style={styles.volunteerName}>{candidate.animalType} rescue · {candidate.location}</Text>
                      <Text style={styles.volunteerEmail}>Case {candidate.id.slice(-6).toUpperCase()} · {candidate.status}</Text>
                    </Pressable>
                  )) : <Text style={styles.formHint}>There are no other eligible cases to link to.</Text>}
                  <Text style={styles.formLabel}>Why are these the same incident?</Text>
                  <TextInput value={duplicateReason} onChangeText={setDuplicateReason} multiline maxLength={1000} placeholder="Same animal and location, reported twice…" placeholderTextColor={colors.muted} style={styles.textInput} />
                  <Pressable
                    accessibilityRole="button"
                    disabled={actionBusy || !canonicalReportId || duplicateReason.trim().length < 3}
                    onPress={() => void performAction('link_duplicate', { canonicalReportId, reason: duplicateReason.trim() })}
                    style={[styles.primaryButton, (actionBusy || !canonicalReportId || duplicateReason.trim().length < 3) && styles.buttonDisabled]}
                  >
                    <Text style={styles.primaryButtonText}>{actionBusy ? 'Linking report…' : 'Confirm duplicate link'}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.infoCard}>
            <Text style={styles.sectionEyebrow}>REPORT</Text>
            <Text style={styles.sectionTitle}>What happened</Text>
            <Text style={styles.description}>{report.description?.trim() || 'No description was provided.'}</Text>
            {report.evidenceImages?.length ? (
              <View style={styles.reportImages}>
                {report.evidenceImages.map((image, index) => <Image key={image.id} accessibilityLabel={`Rescue report photo ${index + 1}`} source={{ uri: image.url }} style={styles.reportImage} />)}
              </View>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.dateRow}>
              <Text style={styles.dateLabel}>Reported</Text>
              <Text style={styles.dateValue}>{formatDate(report.createdAt)}</Text>
            </View>
            {report.updatedAt ? (
              <View style={[styles.dateRow, styles.updatedRow]}>
                <Text style={styles.dateLabel}>Last updated</Text>
                <Text style={styles.dateValue}>{formatDate(report.updatedAt)}</Text>
              </View>
            ) : null}
          </View>

          {report.reporter ? (
            <View style={styles.infoCard}>
              <Text style={styles.sectionEyebrow}>CONTACT</Text>
              <Text style={styles.sectionTitle}>Reporter</Text>
              <Text style={styles.reporterName}>{report.reporter.name || 'Name not provided'}</Text>
              {report.reporter.phone ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Call reporter at ${report.reporter.phone}`}
                  onPress={() => void openContact(`tel:${report.reporter?.phone}`)}
                  style={({ pressed }) => [styles.contactRow, pressed && styles.contactPressed]}
                >
                  <View style={styles.contactIcon}><Text style={styles.contactIconText}>P</Text></View>
                  <View style={styles.contactCopy}>
                    <Text style={styles.contactLabel}>Phone</Text>
                    <Text style={styles.contactValue}>{report.reporter.phone}</Text>
                  </View>
                  <Text style={styles.contactAction}>Call ›</Text>
                </Pressable>
              ) : null}
              {report.reporter.email ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Email reporter at ${report.reporter.email}`}
                  onPress={() => void openContact(`mailto:${report.reporter?.email}`)}
                  style={({ pressed }) => [styles.contactRow, pressed && styles.contactPressed]}
                >
                  <View style={styles.contactIcon}><Text style={styles.contactIconText}>@</Text></View>
                  <View style={styles.contactCopy}>
                    <Text style={styles.contactLabel}>Email</Text>
                    <Text numberOfLines={1} style={styles.contactValue}>{report.reporter.email}</Text>
                  </View>
                  <Text style={styles.contactAction}>Email ›</Text>
                </Pressable>
              ) : null}
              {contactError ? <Text accessibilityRole="alert" style={styles.contactError}>{contactError}</Text> : null}
            </View>
          ) : null}


          {report.allowedActions?.includes('add_update') ? (
            <View style={styles.infoCard}>
              <Text style={styles.sectionEyebrow}>FIELD UPDATE</Text>
              <Text style={styles.sectionTitle}>Share progress with LAHIT</Text>
              <TextInput value={note} onChangeText={setNote} multiline maxLength={5000} placeholder="What happened at the scene? Add a treatment or transport update…" placeholderTextColor={colors.muted} style={[styles.textInput, styles.noteInput]} />
              <Text style={styles.formLabel}>Photo evidence (optional)</Text>
              <View style={styles.photoActions}>
                <Pressable accessibilityRole="button" disabled={updateBusy} onPress={() => void chooseUpdatePhoto(true)} style={[styles.photoButton, updateBusy && styles.buttonDisabled]}>
                  <Text style={styles.photoButtonText}>Take photo</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={updateBusy} onPress={() => void chooseUpdatePhoto(false)} style={[styles.photoButton, updateBusy && styles.buttonDisabled]}>
                  <Text style={styles.photoButtonText}>Choose photo</Text>
                </Pressable>
              </View>
              {updatePhoto ? (
                <View style={styles.photoPreview}>
                  <Image accessibilityLabel="Selected progress photo preview" source={{ uri: updatePhoto.uri }} style={styles.photoThumbnail} />
                  <View style={styles.photoCopy}>
                    <Text numberOfLines={1} style={styles.volunteerName}>{updatePhoto.fileName || 'Progress photo'}</Text>
                    <Text style={styles.formHint}>{uploadedUpdateAssetId ? 'Photo ready to attach' : 'Uploads securely when you post this update'}</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove progress photo" disabled={updateBusy} onPress={removeUpdatePhoto} style={styles.removePhotoButton}>
                    <Text style={styles.removePhotoText}>Remove</Text>
                  </Pressable>
                </View>
              ) : null}
              <Text style={styles.formLabel}>Optional milestone</Text>
              <View style={styles.milestoneRow}>
                {[
                  ['on_scene', 'On scene'],
                  ['in_care', 'In care'],
                  ['treatment_update', 'Treatment'],
                  ['transport', 'Transport'],
                ].map(([value, label]) => (
                  <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: milestone === value }} onPress={() => setMilestone((current) => current === value ? '' : value)} style={[styles.milestoneChip, milestone === value && styles.milestoneChipSelected]}>
                    <Text style={[styles.milestoneText, milestone === value && styles.milestoneTextSelected]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {updateError ? <Text accessibilityRole="alert" style={styles.actionError}>{updateError}</Text> : null}
              <Pressable accessibilityRole="button" disabled={updateBusy || (!note.trim() && !milestone && !updatePhoto)} onPress={() => void saveUpdate()} style={[styles.primaryButton, (updateBusy || (!note.trim() && !milestone && !updatePhoto)) && styles.buttonDisabled]}>
                <Text style={styles.primaryButtonText}>{updateBusy ? 'Uploading and saving…' : 'Post update'}</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.infoCard}>
            <Text style={styles.sectionEyebrow}>TIMELINE</Text>
            <Text style={styles.sectionTitle}>Case activity</Text>
            {activity.length ? activity.map((entry) => (
              <View key={entry.id} style={styles.activityItem}>
                <View style={styles.activityDot} />
                <View style={styles.activityCopy}>
                  <Text style={styles.activityTitle}>{entry.type.replace(/[_-]+/g, ' ')}</Text>
                  <Text style={styles.activityMeta}>{entry.actorName} · {formatDate(entry.createdAt)}</Text>
                  {entry.note ? <Text style={styles.activityNote}>{entry.note}</Text> : null}
                  {entry.reason && (user?.role === 'admin' || user?.role === 'editor') ? <Text style={styles.activityMeta}>Reason: {entry.reason}</Text> : null}
                  {entry.milestone ? <Text style={styles.activityMeta}>Milestone: {entry.milestone.replace(/[_-]+/g, ' ')}</Text> : null}
                  {entry.evidenceImages?.length ? (
                    <View style={styles.activityImages}>
                      {entry.evidenceImages.map((image, index) => <Image key={image.id} accessibilityLabel={`Case update photo ${index + 1}`} source={{ uri: image.url }} style={styles.activityImage} />)}
                    </View>
                  ) : null}
                </View>
              </View>
            )) : <Text style={styles.emptyActivity}>No activity recorded yet.</Text>}
          </View>
          <Text style={styles.footer}>LAHIT Animal Welfare Group</Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  topBar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  backButton: { minWidth: 78, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  backArrow: { marginTop: -2, color: colors.forest, fontSize: 25, lineHeight: 28 },
  backText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  topTitle: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 22, paddingBottom: 30, gap: 14 },
  contentWide: { maxWidth: 1000, paddingHorizontal: 30, paddingTop: 30, paddingBottom: 42, gap: 17 },
  heroCard: { padding: 22, borderRadius: 25, backgroundColor: colors.forestDeep },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  caseLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  caseDot: { width: 6, height: 6, borderRadius: 99, backgroundColor: '#d3a18b' },
  eyebrow: { color: '#ecd2c5', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  heroTitle: { marginTop: 17, color: colors.white, fontSize: 25, fontWeight: '900', letterSpacing: -0.6 },
  caseReference: { marginTop: 5, color: '#bad0c0', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  locationPanel: { marginTop: 19, padding: 13, borderWidth: 1, borderColor: '#416c56', borderRadius: 15, backgroundColor: '#1b4b37' },
  locationEyebrow: { color: '#bad0c0', fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  locationValue: { marginTop: 5, color: colors.white, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  directionsButton: { alignSelf: 'flex-start', marginTop: 10, paddingVertical: 5 },
  directionsText: { color: '#e9cbb9', fontSize: 11, fontWeight: '900' },
  assignmentSummary: { marginTop: 12, color: '#d8e5da', fontSize: 11, fontWeight: '700' },
  infoCard: { padding: 21, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.025, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  sectionEyebrow: { color: colors.terracotta, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 },
  sectionTitle: { marginTop: 4, color: colors.ink, fontSize: 17, fontWeight: '900' },
  description: { marginTop: 10, color: colors.body, fontSize: 13, lineHeight: 21 },
  reportImages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  reportImage: { width: 128, height: 104, borderRadius: 12, backgroundColor: colors.surfaceSoft },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 15, backgroundColor: colors.border },
  dateRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  updatedRow: { marginTop: 10 },
  dateLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  dateValue: { flex: 1, color: colors.body, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  reporterName: { marginTop: 5, marginBottom: 12, color: colors.body, fontSize: 12 },
  contactRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 14, backgroundColor: '#fbfcfa' },
  contactPressed: { backgroundColor: colors.surfaceSoft },
  contactIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#e8f0e9' },
  contactIconText: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  contactCopy: { flex: 1 },
  contactLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' },
  contactValue: { marginTop: 2, color: colors.ink, fontSize: 12, fontWeight: '700' },
  contactAction: { color: colors.forest, fontSize: 10, fontWeight: '900' },
  contactError: { marginTop: 9, color: colors.red, fontSize: 11, lineHeight: 16 },
  actionError: { marginTop: 11, color: colors.red, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  actionButtons: { gap: 8, marginTop: 14 },
  inlineActionButton: { marginTop: 0 },
  buttonDisabled: { opacity: 0.52 },
  assigneeList: { gap: 8, marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  volunteerOption: { padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fbfcfa' },
  volunteerOptionPressed: { backgroundColor: colors.surfaceSoft },
  volunteerName: { color: colors.ink, fontSize: 12, fontWeight: '900' },
  volunteerEmail: { marginTop: 3, color: colors.muted, fontSize: 10 },
  formBlock: { gap: 9, marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  formLabel: { color: colors.body, fontSize: 11, fontWeight: '800' },
  formHint: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  duplicateOption: { padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fbfcfa' },
  duplicateOptionSelected: { borderColor: colors.forest, backgroundColor: colors.surfaceSoft },
  textInput: { minHeight: 78, paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fbfcfa', color: colors.ink, fontSize: 12, lineHeight: 18, textAlignVertical: 'top' },
  noteInput: { minHeight: 112, marginTop: 12, marginBottom: 12 },
  photoActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photoButton: { minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: '#fbfcfa' },
  photoButtonText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  photoPreview: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: '#fbfcfa' },
  photoThumbnail: { width: 52, height: 52, borderRadius: 9, backgroundColor: colors.surfaceSoft },
  photoCopy: { flex: 1 },
  removePhotoButton: { paddingHorizontal: 8, paddingVertical: 7 },
  removePhotoText: { color: colors.red, fontSize: 10, fontWeight: '900' },
  milestoneRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8, marginBottom: 12 },
  milestoneChip: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 99, backgroundColor: colors.surface },
  milestoneChipSelected: { borderColor: colors.forest, backgroundColor: colors.forest },
  milestoneText: { color: colors.body, fontSize: 10, fontWeight: '700' },
  milestoneTextSelected: { color: colors.white },
  activityItem: { flexDirection: 'row', gap: 10, marginTop: 15 },
  activityDot: { width: 8, height: 8, marginTop: 4, borderRadius: 99, backgroundColor: colors.terracotta },
  activityCopy: { flex: 1 },
  activityTitle: { color: colors.ink, fontSize: 12, fontWeight: '900', textTransform: 'capitalize' },
  activityMeta: { marginTop: 4, color: colors.muted, fontSize: 10, lineHeight: 15 },
  activityNote: { marginTop: 6, color: colors.body, fontSize: 12, lineHeight: 18 },
  activityImages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  activityImage: { width: 112, height: 92, borderRadius: 11, backgroundColor: colors.surfaceSoft },
  emptyActivity: { marginTop: 10, color: colors.muted, fontSize: 12 },
  footer: { paddingTop: 6, color: colors.muted, fontSize: 10, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  centerText: { color: colors.body, fontSize: 13, fontWeight: '600' },
  stateWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  stateCard: { alignItems: 'center', padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: 22, backgroundColor: colors.surface },
  errorIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.redSoft },
  errorIconText: { color: colors.red, fontSize: 20, fontWeight: '900' },
  stateTitle: { marginTop: 14, color: colors.ink, fontSize: 18, fontWeight: '900' },
  stateBody: { marginTop: 7, color: colors.body, fontSize: 12, lineHeight: 19, textAlign: 'center' },
  primaryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginTop: 18, borderRadius: 13, backgroundColor: colors.forest },
  primaryButtonText: { color: colors.white, fontSize: 12, fontWeight: '900' },
  secondaryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginTop: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 13, backgroundColor: colors.surfaceSoft },
  secondaryButtonText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
