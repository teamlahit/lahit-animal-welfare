import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type EvidencePhoto = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
};

type UploadTarget =
  | { purpose: 'report_evidence'; draftId: string }
  | { purpose: 'case_update'; reportId: string };

type UploadSignature = {
  success: boolean;
  data: {
    uploadId: string;
    uploadUrl: string;
    fields: Record<string, string>;
    maxBytes: number;
  };
};

const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024;

export async function prepareEvidencePhoto(photo: { uri: string; width: number; height: number }, includeBase64 = false) {
  const image = ImageManipulator.manipulate(photo.uri);
  const maxEdge = includeBase64 ? 1280 : 1920;
  if (Math.max(photo.width, photo.height) > maxEdge) {
    image.resize(photo.width >= photo.height ? { width: maxEdge } : { height: maxEdge });
  }
  const rendered = await image.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.75, format: SaveFormat.JPEG, base64: includeBase64 });
  return { uri: saved.uri, mimeType: 'image/jpeg', base64: saved.base64 };
}

export async function uploadEvidence(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  photo: EvidencePhoto,
  target: UploadTarget,
) {
  if (photo.fileSize && photo.fileSize > MAX_EVIDENCE_BYTES) {
    throw new Error('Choose a photo smaller than 8 MB.');
  }
  let webPhoto: Blob | undefined;
  if (Platform.OS === 'web') {
    if (!/^(?:blob:|data:image\/)/.test(photo.uri)) throw new Error('Choose a photo from this device.');
    const localPhoto = await fetch(photo.uri).catch(() => null);
    if (!localPhoto?.ok) throw new Error('The photo could not be read. Choose it again.');
    webPhoto = await localPhoto.blob();
    if (!webPhoto.size) throw new Error('The selected photo is empty. Choose another photo.');
    if (webPhoto.size > MAX_EVIDENCE_BYTES) throw new Error('Choose a photo smaller than 8 MB.');
  }
  const mimeType = (webPhoto?.type || photo.mimeType || 'image/jpeg').toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    throw new Error('Choose a JPG, PNG, or WebP photo.');
  }

  const signed = await apiFetch<UploadSignature>('uploads/sign', {
    method: 'POST',
    body: JSON.stringify(target),
  });
  const form = new FormData();
  Object.entries(signed.data.fields).forEach(([key, value]) => form.append(key, value));
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const name = photo.fileName || `lahit-evidence.${extension}`;
  if (webPhoto) form.append('file', webPhoto, name);
  else form.append('file', { uri: photo.uri, name, type: mimeType } as unknown as Blob);

  const response = await fetch(signed.data.uploadUrl, { method: 'POST', body: form });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.public_id) {
    throw new Error(result?.error?.message || 'The photo upload failed. Try again.');
  }

  await apiFetch('uploads/complete', {
    method: 'POST',
    body: JSON.stringify({ uploadId: signed.data.uploadId, providerAssetId: result.public_id }),
  });
  return signed.data.uploadId as string;
}

export async function getEvidenceUrl(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  assetId: string,
) {
  const response = await apiFetch<{ success: boolean; data: { url: string; expiresIn: number } }>(
    `uploads/${encodeURIComponent(assetId)}`,
  );
  return response.data.url;
}
