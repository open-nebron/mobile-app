import { useServerStore } from '@/stores/server-store';
import type { PresignedUploadSlot } from '@/types';
import type {
  FavoriteStickerEntry,
  StickerInspectInfo,
  StickerItem,
  StickerPack,
} from '@/types/chat';
import { apiRequest } from './api-client';
import { normalizeAssetMime, uploadPresignedAsset, type MobileFileAsset } from './upload-helper';

export const ACCEPTED_STICKER_MIME_TYPES = [
  'image/webp',
  'image/gif',
  'image/apng',
  'image/png',
] as const;

export type AcceptedStickerMimeType = (typeof ACCEPTED_STICKER_MIME_TYPES)[number];

export const MAX_STICKER_BYTES = 1024 * 1024; // 1 MB

export function sanitizeStickerName(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
}

export function resolveStickerMime(asset: MobileFileAsset): AcceptedStickerMimeType {
  const rawType = asset.mimeType?.trim().toLowerCase();
  const lowerName = (asset.name || asset.uri || '').toLowerCase();
  const candidate =
    rawType === 'image/apng' || lowerName.endsWith('.apng')
      ? 'image/apng'
      : normalizeAssetMime(asset);

  if ((ACCEPTED_STICKER_MIME_TYPES as readonly string[]).includes(candidate)) {
    return candidate as AcceptedStickerMimeType;
  }

  throw new Error(
    `Stickers must be PNG, WebP, GIF, or APNG (selected file is ${candidate || 'unsupported'}).`
  );
}

export const stickersApi = {
  async listMyPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?includeStickers=${includeStickers ? '1' : '0'}`
    );
    return res.packs || [];
  },

  async listSavedPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?scope=saved&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return res.packs || [];
  },

  async listAvailablePacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?scope=available&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return res.packs || [];
  },

  async listTrendingPacks(includeStickers = true, query?: string): Promise<StickerPack[]> {
    const q = query?.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?scope=trending&includeStickers=${includeStickers ? '1' : '0'}${q}`
    );
    return res.packs || [];
  },

  async listSpacePacks(spaceId: string, includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?spaceId=${encodeURIComponent(spaceId)}&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return res.packs || [];
  },

  async getPack(packId: string): Promise<{
    pack: StickerPack;
    stickers: StickerItem[];
    isSaved?: boolean;
    isOwner?: boolean;
  }> {
    return apiRequest('core', `/sticker-packs/${encodeURIComponent(packId)}`);
  },

  async getSharedPack(code: string): Promise<{
    pack: StickerPack;
    stickers: StickerItem[];
    isSaved: boolean;
    isOwner: boolean;
  }> {
    return apiRequest('core', `/sticker-packs/shared/${encodeURIComponent(code.trim())}`);
  },

  async createPack(input: {
    title: string;
    description?: string;
    isPublic?: boolean;
  }): Promise<StickerPack> {
    const res = await apiRequest<{ pack: StickerPack }>('core', '/sticker-packs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.pack;
  },

  async updatePack(
    packId: string,
    input: { name?: string; description?: string; isPublic?: boolean }
  ): Promise<StickerPack> {
    const res = await apiRequest<{ pack: StickerPack }>(
      'core',
      `/sticker-packs/${encodeURIComponent(packId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.pack;
  },

  async sharePack(
    packId: string
  ): Promise<{ shareCode: string; sharePath: string; pack: StickerPack }> {
    return apiRequest('core', `/sticker-packs/${encodeURIComponent(packId)}/share`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async savePack(packId: string): Promise<{ pack: StickerPack; isSaved: boolean }> {
    return apiRequest('core', `/sticker-packs/${encodeURIComponent(packId)}/save`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async saveSharedPack(code: string): Promise<{ pack: StickerPack; isSaved: boolean }> {
    return apiRequest('core', `/sticker-packs/shared/${encodeURIComponent(code.trim())}/save`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async unsavePack(packId: string): Promise<void> {
    await apiRequest<void>('core', `/sticker-packs/${encodeURIComponent(packId)}/save`, {
      method: 'DELETE',
    });
  },

  async getStickerUploadUrl(
    packId: string,
    params: { contentType: AcceptedStickerMimeType; contentLength: number }
  ): Promise<PresignedUploadSlot> {
    return apiRequest<PresignedUploadSlot>(
      'core',
      `/sticker-packs/${encodeURIComponent(packId)}/stickers/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
  },

  async confirmSticker(
    packId: string,
    params: { name: string; fileKey: string; width: number; height: number }
  ): Promise<StickerItem> {
    const res = await apiRequest<{ sticker: StickerItem }>(
      'core',
      `/sticker-packs/${encodeURIComponent(packId)}/stickers/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return res.sticker;
  },

  async uploadSticker(
    packId: string,
    params: {
      name: string;
      asset: MobileFileAsset;
      width: number;
      height: number;
    }
  ): Promise<StickerItem> {
    const sanitized = sanitizeStickerName(params.name);
    if (!sanitized) {
      throw new Error('Sticker name must have 1-30 lowercase letters or numbers (a-z, 0-9).');
    }

    const contentType = resolveStickerMime(params.asset);
    const contentLength =
      params.asset.fileSize && params.asset.fileSize > 0 ? params.asset.fileSize : 1024;
    if (contentLength > MAX_STICKER_BYTES) {
      throw new Error('Sticker file exceeds the 1 MB maximum size.');
    }

    const slot = await this.getStickerUploadUrl(packId, { contentType, contentLength });
    await uploadPresignedAsset(
      slot,
      { ...params.asset, mimeType: contentType },
      useServerStore.getState().config
    );
    return this.confirmSticker(packId, {
      name: sanitized,
      fileKey: slot.objectKey,
      width: Math.max(1, Math.min(4096, Math.round(params.width || 512))),
      height: Math.max(1, Math.min(4096, Math.round(params.height || 512))),
    });
  },

  async getStickerInfo(stickerId: string): Promise<StickerInspectInfo> {
    return apiRequest('core', `/stickers/${encodeURIComponent(stickerId)}/info`);
  },

  async listFavorites(): Promise<FavoriteStickerEntry[]> {
    const res = await apiRequest<{ favorites: FavoriteStickerEntry[] }>('core', '/stickers/favorites');
    return res.favorites || [];
  },

  async addFavorite(stickerId: string): Promise<{ sticker: StickerItem }> {
    return apiRequest('core', `/stickers/${encodeURIComponent(stickerId)}/favorite`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async removeFavorite(stickerId: string): Promise<void> {
    await apiRequest<void>('core', `/stickers/${encodeURIComponent(stickerId)}/favorite`, {
      method: 'DELETE',
    });
  },

  async copyStickerToPack(
    stickerId: string,
    input: { targetPackId?: string; newPackName?: string; newPackIsPublic?: boolean; name?: string }
  ): Promise<{ sticker: StickerItem; pack: StickerPack }> {
    return apiRequest('core', `/stickers/${encodeURIComponent(stickerId)}/copy`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async searchStickers(
    query: string,
    limit = 40
  ): Promise<Array<StickerItem & { packName: string; isPublic: boolean; shareCode: string | null }>> {
    if (!query.trim()) return [];
    const res = await apiRequest<{
      stickers: Array<StickerItem & { packName: string; isPublic: boolean; shareCode: string | null }>;
    }>('core', `/stickers/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`);
    return res.stickers || [];
  },

  async deleteSticker(packId: string, stickerId: string): Promise<void> {
    await apiRequest<void>(
      'core',
      `/sticker-packs/${encodeURIComponent(packId)}/stickers/${encodeURIComponent(stickerId)}`,
      { method: 'DELETE' }
    );
  },

  async publishPack(packId: string, isPublic = true): Promise<StickerPack> {
    const res = await apiRequest<{ pack: StickerPack }>(
      'core',
      `/sticker-packs/${encodeURIComponent(packId)}/publish`,
      {
        method: 'POST',
        body: JSON.stringify({ isPublic }),
      }
    );
    return res.pack;
  },

  async deletePack(packId: string): Promise<void> {
    await apiRequest<void>('core', `/sticker-packs/${encodeURIComponent(packId)}`, {
      method: 'DELETE',
    });
  },
};
