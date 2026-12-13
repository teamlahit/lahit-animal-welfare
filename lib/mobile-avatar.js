import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import {
  createEvidenceUploadFields, EVIDENCE_FOLDER, mobileEvidenceConfig, privateEvidenceUrl,
} from '@/lib/mobile-evidence';

const prefix = EVIDENCE_FOLDER + '/profiles/';

export function mobileAvatarUrl(publicId) {
  if (typeof publicId !== 'string' || !publicId.startsWith(prefix)) return null;
  try {
    return privateEvidenceUrl({ publicId, format: 'jpg' });
  } catch {
    return null;
  }
}

export async function uploadMobileAvatar(jpeg, accountId) {
  const publicId = prefix + accountId + '/' + randomUUID();
  const timestamp = Math.floor(Date.now() / 1000);
  const { uploadUrl, fields } = createEvidenceUploadFields({ publicId, timestamp });
  const { apiSecret } = mobileEvidenceConfig();
  const transformation = 'c_limit,f_jpg,h_256,w_256';
  const params = { public_id: publicId, timestamp, type: 'authenticated', overwrite: 'false', transformation };
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...params, api_key: fields.api_key, signature: cloudinary.utils.api_sign_request(params, apiSecret) })) {
    form.append(key, String(value));
  }
  form.append('file', 'data:image/jpeg;base64,' + jpeg);

  try {
    const response = await fetch(uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(10000) });
    const uploaded = response.ok ? await response.json() : null;
    if (uploaded?.public_id !== publicId || uploaded.type !== 'authenticated' || uploaded.format !== 'jpg') {
      throw new Error('Could not verify the profile photo.');
    }
    return publicId;
  } catch (error) {
    await removeMobileAvatar(publicId).catch(() => {});
    throw error;
  }
}

export async function removeMobileAvatar(publicId) {
  if (typeof publicId !== 'string' || !publicId.startsWith(prefix)) return;
  const { cloudName, apiKey, apiSecret } = mobileEvidenceConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp, type: 'authenticated' };
  const form = new URLSearchParams({
    ...params, timestamp: String(timestamp), api_key: apiKey,
    signature: cloudinary.utils.api_sign_request(params, apiSecret),
  });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Could not remove the previous profile photo.');
}
