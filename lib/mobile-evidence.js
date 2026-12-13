import { v2 as cloudinary } from 'cloudinary';
import { createHash, randomUUID } from 'node:crypto';
import MobileEvidenceUpload from '@/models/MobileEvidenceUpload';

const mobileStaging = process.env.LAHIT_MOBILE_STAGING === '1';
const liveWebsite = process.env.VERCEL_ENV === 'production' && !mobileStaging;
export const EVIDENCE_FOLDER = mobileStaging ? 'lahit-mobile-staging/evidence' : 'lahit-mobile/evidence';
export const MAX_EVIDENCE_BYTES = 8 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const PRIVATE_REPORT_IMAGE = /^private-report-photo:(jpg|jpeg|png|webp):(lahit-mobile(?:-staging)?\/evidence\/guest\/[a-f\d]{64})$/;

export class EvidenceError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'EvidenceError';
    this.code = code;
    this.status = status;
  }
}

export function usesPrivateReportPhotos() {
  return mobileStaging || liveWebsite;
}

export function mobileEvidenceConfig() {
  const enabled = mobileStaging
    ? process.env.LAHIT_MOBILE_UPLOADS_ENABLED === '1'
    : liveWebsite && process.env.LAHIT_MOBILE_UPLOADS_ENABLED !== '0';
  if (!enabled) {
    throw new EvidenceError('uploads_disabled', 'Mobile evidence uploads are not enabled for this environment.', 503);
  }
  const cloudName = mobileStaging ? process.env.LAHIT_MOBILE_CLOUDINARY_CLOUD_NAME : process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = mobileStaging ? process.env.LAHIT_MOBILE_CLOUDINARY_API_KEY : process.env.CLOUDINARY_API_KEY;
  const apiSecret = mobileStaging ? process.env.LAHIT_MOBILE_CLOUDINARY_API_SECRET : process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new EvidenceError('uploads_unconfigured', 'Evidence storage is not configured.', 503);
  }
  return { cloudName, apiKey, apiSecret };
}

export function createEvidenceUploadFields({ publicId, timestamp }) {
  const { cloudName, apiKey, apiSecret } = mobileEvidenceConfig();
  const signedParams = {
    overwrite: 'false',
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };
  const signature = cloudinary.utils.api_sign_request(signedParams, apiSecret);
  return {
    cloudName,
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    fields: { ...signedParams, api_key: apiKey, signature },
  };
}

export async function verifyCloudinaryEvidence(publicId) {
  const { cloudName, apiKey, apiSecret } = mobileEvidenceConfig();
  const encodedPublicId = publicId.split('/').map(encodeURIComponent).join('/');
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/resources/image/authenticated/${encodedPublicId}`;
  const response = await fetch(endpoint, {
    headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}` },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (response.status === 404) throw new EvidenceError('asset_not_found', 'The uploaded photo could not be verified.', 404);
  if (!response.ok) throw new EvidenceError('storage_unavailable', 'Evidence storage could not verify the photo.', 502);
  const asset = await response.json();
  const expectedPrefix = `${EVIDENCE_FOLDER}/`;
  if (
    asset.public_id !== publicId || asset.type !== 'authenticated' ||
    !publicId.startsWith(expectedPrefix) || !Number.isInteger(asset.bytes) ||
    asset.bytes < 1 || asset.bytes > MAX_EVIDENCE_BYTES ||
    !ALLOWED_FORMATS.has(String(asset.format || '').toLowerCase())
  ) {
    throw new EvidenceError('invalid_asset', 'Choose a JPG, PNG, or WebP photo no larger than 8 MB.', 422);
  }
  return { format: String(asset.format).toLowerCase(), bytes: asset.bytes };
}

export function privateEvidenceUrl(asset, expiresInSeconds = 600) {
  const { cloudName, apiKey, apiSecret } = mobileEvidenceConfig();
  if (!asset.publicId.startsWith(EVIDENCE_FOLDER + '/')) {
    throw new EvidenceError('invalid_asset', 'This photo is outside the configured evidence storage.', 422);
  }
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return cloudinary.utils.private_download_url(asset.publicId, asset.format, {
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    resource_type: 'image',
    type: 'authenticated',
    expires_at: expiresAt,
    secure: true,
  });
}

export async function uploadGuestPhoto(image, idempotencyKey) {
  const fingerprint = createHash('sha256').update(idempotencyKey || randomUUID()).update('\0').update(image).digest('hex');
  const publicId = `${EVIDENCE_FOLDER}/guest/${fingerprint}`;
  const { uploadUrl, fields } = createEvidenceUploadFields({ publicId, timestamp: Math.floor(Date.now() / 1000) });
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, String(value)));
  form.append('file', image);
  let format;
  try {
    const response = await fetch(uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(12000) });
    const asset = response.ok ? await response.json() : null;
    if (asset?.public_id === publicId && asset.type === 'authenticated' && Number.isInteger(asset.bytes) && asset.bytes > 0 && asset.bytes <= 2_000_000) {
      format = String(asset.format || '').toLowerCase();
    }
    if (!ALLOWED_FORMATS.has(format)) format = (await verifyCloudinaryEvidence(publicId)).format;
  } catch {
    throw new EvidenceError('upload_unavailable', 'The photo could not be saved. Retry or send the report without it.', 502);
  }
  return `private-report-photo:${format}:${publicId}`;
}

export function reportImageForDelivery(image) {
  const matched = PRIVATE_REPORT_IMAGE.exec(image || '');
  if (matched) {
    try {
      return privateEvidenceUrl({ format: matched[1], publicId: matched[2] });
    } catch {
      return '';
    }
  }
  return /^https:\/\//i.test(image || '') ? image : '';
}

export async function evidenceImagesForAssets(assetIds = []) {
  const ids = [...new Set(assetIds.filter((value) => typeof value === 'string'))];
  if (!ids.length) return [];
  try {
    const assets = await MobileEvidenceUpload.find({ assetId: { $in: ids }, status: 'attached' })
      .select('assetId publicId format')
      .lean();
    return assets.map((asset) => ({
      id: asset.assetId,
      url: privateEvidenceUrl(asset),
      expiresIn: 600,
    }));
  } catch {
    return [];
  }
}

export async function attachEvidenceAssets({ assetIds, ownerUserId, purpose, draftId = null, reportId = null, session }) {
  if (!assetIds?.length) return [];
  const ids = [...new Set(assetIds)];
  if (
    ids.length !== assetIds.length || ids.length > 3 ||
    ids.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))
  ) {
    throw new EvidenceError('invalid_asset_ids', 'The selected photo list is invalid.', 422);
  }
  const query = {
    assetId: { $in: ids },
    ownerUserId,
    purpose,
    status: 'completed',
    expiresAt: { $gt: new Date() },
  };
  if (purpose === 'report_evidence') query.draftId = draftId;
  if (purpose === 'case_update') {
    query.reportId = reportId;
  }
  const uploads = await MobileEvidenceUpload.find(query).session(session).lean();
  if (uploads.length !== ids.length) {
    throw new EvidenceError('asset_unavailable', 'One or more photos expired or do not belong to this update.', 409);
  }
  const result = await MobileEvidenceUpload.updateMany(
    { ...query, assetId: { $in: ids } },
    { $set: { reportId, status: 'attached', expiresAt: null } },
    { session },
  );
  if (result.modifiedCount !== ids.length) {
    throw new EvidenceError('asset_already_attached', 'One or more photos were already attached to another case update.', 409);
  }
  return ids;
}
