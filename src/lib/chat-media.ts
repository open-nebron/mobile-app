import * as FileSystem from 'expo-file-system/legacy';
import { apiRequest } from './api-client';
import type { ChatMessage } from '@/types/chat';

const MEDIA_DIR = `${FileSystem.documentDirectory ?? ''}nebron-media/`;
const messageFileKeyIndex = new Map<string, string>();
const presignedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export interface MobileUploadProgress {
  sent: number;
  total: number;
  percent: number;
}

export function registerMobileMediaKey(messageId: string, fileKey?: string | null): void {
  if (messageId && fileKey) {
    messageFileKeyIndex.set(messageId, fileKey);
  }
}

export function getRegisteredMobileMediaKey(messageId: string): string | undefined {
  return messageFileKeyIndex.get(messageId);
}

function fileKeyToLocalFilename(fileKey: string): string {
  return fileKey.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function getLocalMediaPath(fileKey: string): string {
  return `${MEDIA_DIR}${fileKeyToLocalFilename(fileKey)}`;
}

async function ensureMediaDir(): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const info = await FileSystem.getInfoAsync(MEDIA_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(MEDIA_DIR, { intermediates: true });
  }
}

export async function getLocalCachedMediaUriIfExists(fileKey: string): Promise<string | null> {
  if (!fileKey || !FileSystem.documentDirectory) return null;
  try {
    const localPath = getLocalMediaPath(fileKey);
    const info = await FileSystem.getInfoAsync(localPath);
    return info.exists ? localPath : null;
  } catch {
    return null;
  }
}

export async function getMediaDownloadUrl(fileKey: string): Promise<string> {
  const cached = presignedUrlCache.get(fileKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }
  const { downloadUrl } = await apiRequest<{ downloadUrl: string }>(
    'chat',
    `/media/url?fileKey=${encodeURIComponent(fileKey)}`
  );
  // Presigned URLs last ~5 minutes; cache for 3.5 minutes to avoid redundant requests.
  presignedUrlCache.set(fileKey, {
    url: downloadUrl,
    expiresAt: now + 210_000,
  });
  return downloadUrl;
}

export async function uploadMobileChatMedia(params: {
  uri: string;
  fileSize: number;
  mimeType: string;
  isEncrypted: boolean;
  conversationId: string;
  replyToId?: string;
  onProgress?: (progress: MobileUploadProgress) => void;
}): Promise<ChatMessage> {
  const { uri, fileSize, mimeType, isEncrypted, conversationId, replyToId, onProgress } = params;

  const { uploadUrl, fileKey } = await apiRequest<{
    uploadUrl: string;
    fileKey: string;
    expiresIn: number;
  }>('chat', '/media/reserve', {
    method: 'POST',
    body: JSON.stringify({
      fileSize,
      mimeType,
      isEncrypted,
    }),
  });

  onProgress?.({ sent: 0, total: fileSize || 0, percent: 0 });

  try {
    const task = FileSystem.createUploadTask(
      uploadUrl,
      uri,
      {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          'Content-Type': mimeType || 'application/octet-stream',
        },
      },
      (data) => {
        const sent = data.totalBytesSent || 0;
        const total = data.totalBytesExpectedToSend > 0 ? data.totalBytesExpectedToSend : fileSize || 0;
        const percent = total > 0 ? Math.min(100, Math.round((sent / total) * 100)) : 0;
        onProgress?.({ sent, total, percent });
      }
    );
    const uploadRes = await task.uploadAsync();
    if (!uploadRes || uploadRes.status < 200 || uploadRes.status >= 300) {
      throw new Error(`Direct upload failed (${uploadRes?.status ?? 'cancelled'})`);
    }
    onProgress?.({ sent: fileSize || 0, total: fileSize || 0, percent: 100 });
  } catch (err) {
    await apiRequest('chat', '/media/refund', {
      method: 'POST',
      body: JSON.stringify({ fileKey, fileSize }),
    }).catch(() => undefined);
    throw err;
  }

  const confirmRes = await apiRequest<{ ok: boolean; message: ChatMessage }>(
    'chat',
    '/media/confirm',
    {
      method: 'POST',
      body: JSON.stringify({
        fileKey,
        fileSize,
        mimeType,
        isEncrypted,
        conversationId,
        replyToId,
        encrypted: isEncrypted,
      }),
    }
  );

  if (confirmRes.message?.id) {
    registerMobileMediaKey(confirmRes.message.id, fileKey);
  }
  return confirmRes.message;
}

export async function getLocalCachedMediaUri(fileKey: string): Promise<string> {
  if (!FileSystem.documentDirectory) {
    const { downloadUrl } = await apiRequest<{ downloadUrl: string }>(
      'chat',
      `/media/url?fileKey=${encodeURIComponent(fileKey)}`
    );
    return downloadUrl;
  }

  await ensureMediaDir();
  const localPath = getLocalMediaPath(fileKey);
  const info = await FileSystem.getInfoAsync(localPath);
  if (info.exists) {
    return localPath;
  }

  const { downloadUrl } = await apiRequest<{ downloadUrl: string }>(
    'chat',
    `/media/url?fileKey=${encodeURIComponent(fileKey)}`
  );
  const downloaded = await FileSystem.downloadAsync(downloadUrl, localPath);
  return downloaded.uri;
}

export async function deleteLocalCachedMedia(fileKey: string): Promise<void> {
  if (!fileKey || !FileSystem.documentDirectory) return;
  try {
    const localPath = getLocalMediaPath(fileKey);
    await FileSystem.deleteAsync(localPath, { idempotent: true });
  } catch {
    // Ignore cleanup errors
  }
}
