export type EvidencePhoto = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
};

type UploadTarget =
  | { purpose: 'report_evidence'; draftId: string }
  | { purpose: 'case_update'; reportId: string; assignmentId: string };

type UploadSignature = {
  success: boolean;
  data: {
    uploadId: string;
    uploadUrl: string;
    fields: Record<string, string>;
    maxBytes: number;
  };
};

export async function uploadEvidence(
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>,
  photo: EvidencePhoto,
  target: UploadTarget,
) {
  if (photo.fileSize && photo.fileSize > 8 * 1024 * 1024) {
    throw new Error('Choose a photo smaller than 8 MB.');
  }
  const mimeType = photo.mimeType || 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType.toLowerCase())) {
    throw new Error('Choose a JPG, PNG, or WebP photo.');
  }

  const signed = await apiFetch<UploadSignature>('uploads/sign', {
    method: 'POST',
    body: JSON.stringify(target),
  });
  const form = new FormData();
  Object.entries(signed.data.fields).forEach(([key, value]) => form.append(key, value));
  const extension = mimeType.toLowerCase() === 'image/png' ? 'png' : mimeType.toLowerCase() === 'image/webp' ? 'webp' : 'jpg';
  form.append('file', {
    uri: photo.uri,
    name: photo.fileName || `lahit-evidence.${extension}`,
    type: mimeType,
  } as unknown as Blob);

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
