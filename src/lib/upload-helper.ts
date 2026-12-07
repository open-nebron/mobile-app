import { normalizeMediaUrl, type ServerConfig } from './server-config';
import type { PresignedUploadSlot } from '@/types';

export interface MobileFileAsset {
  uri: string;
  name?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
}

export function normalizeAssetMime(asset: MobileFileAsset): string {
  const rawType = asset.mimeType?.trim().toLowerCase();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if (rawType && rawType !== 'application/mp4') {
    return rawType;
  }
  const lower = (asset.name || asset.uri || '').toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function uploadFormDataWithXhr(url: string, formData: FormData): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => {
      reject(new Error('Network error during media upload'));
    };
    xhr.ontimeout = () => {
      reject(new Error('Media upload timed out'));
    };
    xhr.send(formData);
  });
}

export async function uploadPresignedAsset(
  slot: PresignedUploadSlot,
  asset: MobileFileAsset,
  serverConfig: ServerConfig,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const uploadUrl = normalizeMediaUrl(slot.uploadUrl, serverConfig);
  const mimeType = normalizeAssetMime(asset);
  const fileName =
    asset.name ||
    `upload_${Date.now()}.${mimeType.split('/')[1] || 'jpg'}`;

  if (slot.fields) {
    const formData = new FormData();
    Object.entries(slot.fields).forEach(([k, v]) => {
      formData.append(k, v);
    });
    formData.append('file', {
      uri: asset.uri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);

    // Expo SDK 58's global fetch throws "Unsupported FormDataPart implementation"
    // for React Native { uri, name, type } parts; XMLHttpRequest uses RN NetworkingModule.
    if (fetchImpl === fetch && typeof XMLHttpRequest !== 'undefined') {
      await uploadFormDataWithXhr(uploadUrl, formData);
      return;
    }

    const res = await fetchImpl(uploadUrl, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      throw new Error(`Storage upload failed (${res.status})`);
    }
    return;
  }

  const blobRes = await fetchImpl(asset.uri);
  const blob = await blobRes.blob();
  const headers: Record<string, string> = {
    'Content-Type': mimeType,
  };
  if (slot.headers) {
    Object.entries(slot.headers).forEach(([k, v]) => {
      if (k.toLowerCase() !== 'content-type') headers[k] = v;
    });
  }

  const putRes = await fetchImpl(uploadUrl, {
    method: slot.method || 'PUT',
    headers,
    body: blob,
  });
  if (!putRes.ok) {
    throw new Error(`Storage upload failed (${putRes.status})`);
  }
}
