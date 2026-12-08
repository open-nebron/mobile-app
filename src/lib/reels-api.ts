import type { Comment, PresignedUploadSlot, ReelItem, ReelsFeedResponse } from '@/types';
import { apiRequest } from './api-client';
import { uploadPresignedAsset, type MobileFileAsset } from './upload-helper';
import { useServerStore } from '@/stores/server-store';

export const reelsApi = {
  async getFeedReels(cursor?: string, limit: number = 10): Promise<ReelsFeedResponse> {
    const sp = new URLSearchParams({ limit: String(limit) });
    if (cursor) sp.set('cursor', cursor);
    return apiRequest<ReelsFeedResponse>('core', `/reels?${sp.toString()}`);
  },

  async getUserReels(userId: string, limit: number = 12): Promise<ReelsFeedResponse> {
    return apiRequest<ReelsFeedResponse>(
      'core',
      `/users/${encodeURIComponent(userId)}/reels?limit=${limit}`
    );
  },

  async getReelById(id: string): Promise<ReelItem> {
    return apiRequest<ReelItem>('core', `/reels/${encodeURIComponent(id)}`);
  },

  async recordView(id: string): Promise<void> {
    await apiRequest('core', `/reels/${encodeURIComponent(id)}/view`, {
      method: 'POST',
    });
  },

  async likeReel(id: string): Promise<{ liked: boolean; likeCount: number }> {
    return apiRequest('core', `/reels/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  },

  async unlikeReel(id: string): Promise<{ liked: boolean; likeCount: number }> {
    return apiRequest('core', `/reels/${encodeURIComponent(id)}/like`, {
      method: 'DELETE',
    });
  },

  async saveReel(id: string): Promise<void> {
    await apiRequest('core', `/reels/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    });
  },

  async unsaveReel(id: string): Promise<void> {
    await apiRequest('core', `/reels/${encodeURIComponent(id)}/save`, {
      method: 'DELETE',
    });
  },

  async shareReel(id: string): Promise<{ url?: string; shareCount?: number }> {
    return apiRequest('core', '/share', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'reel', contentId: id }),
    });
  },

  async deleteReel(id: string): Promise<void> {
    await apiRequest('core', `/reels/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getComments(reelId: string, limit: number = 30): Promise<Comment[]> {
    return apiRequest<Comment[]>(
      'core',
      `/reels/${encodeURIComponent(reelId)}/comments?limit=${limit}`
    );
  },

  async createComment(reelId: string, body: string): Promise<Comment> {
    return apiRequest<Comment>('core', `/reels/${encodeURIComponent(reelId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  async publishReelAsset(
    asset: MobileFileAsset,
    durationSeconds: number,
    caption?: string | null
  ): Promise<ReelItem> {
    const contentLength = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 4096;
    const slot = await apiRequest<PresignedUploadSlot>('core', '/reels/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'video/mp4', contentLength }),
    });
    await uploadPresignedAsset(slot, asset, useServerStore.getState().config);
    return apiRequest<ReelItem>('core', '/reels/confirm', {
      method: 'POST',
      body: JSON.stringify({
        videoKey: slot.objectKey,
        duration: Math.max(5, Math.min(120, Math.round(durationSeconds || 10))),
        caption: caption?.trim() || null,
      }),
    });
  },
};
