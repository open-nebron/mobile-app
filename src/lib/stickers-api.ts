import type { StickerPack } from '@/types/chat';
import { apiRequest } from './api-client';

export const stickersApi = {
  async listMyPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?includeStickers=${includeStickers ? '1' : '0'}`
    );
    return res.packs || [];
  },

  async listTrendingPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiRequest<{ packs: StickerPack[] }>(
      'core',
      `/sticker-packs?scope=trending&includeStickers=${includeStickers ? '1' : '0'}`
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

  async deletePack(packId: string): Promise<void> {
    await apiRequest<void>('core', `/sticker-packs/${encodeURIComponent(packId)}`, {
      method: 'DELETE',
    });
  },
};
