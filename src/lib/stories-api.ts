import type {
  PresignedUploadSlot,
  StoriesFeedResponse,
  StoryGroup,
  StoryItem,
  StoryMediaType,
  StoryViewersResponse,
} from '@/types';
import { apiRequest } from './api-client';
import { normalizeAssetMime, uploadPresignedAsset, type MobileFileAsset } from './upload-helper';
import { useServerStore } from '@/stores/server-store';

export const storiesApi = {
  async getStories(): Promise<StoriesFeedResponse> {
    return apiRequest<StoriesFeedResponse>('core', '/stories');
  },

  async getUserStories(userId: string): Promise<StoryGroup> {
    return apiRequest<StoryGroup>('core', `/stories/${encodeURIComponent(userId)}`);
  },

  async viewStory(storyId: string): Promise<void> {
    return apiRequest<void>('core', `/stories/${encodeURIComponent(storyId)}/view`, {
      method: 'POST',
    });
  },

  async deleteStory(storyId: string): Promise<void> {
    return apiRequest<void>('core', `/stories/${encodeURIComponent(storyId)}`, {
      method: 'DELETE',
    });
  },

  async getStoryViewers(storyId: string): Promise<StoryViewersResponse> {
    return apiRequest<StoryViewersResponse>(
      'core',
      `/stories/${encodeURIComponent(storyId)}/viewers`
    );
  },

  async getUploadUrl(contentType: string, contentLength: number): Promise<PresignedUploadSlot> {
    return apiRequest<PresignedUploadSlot>('core', '/stories/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentLength }),
    });
  },

  async confirmStory(payload: {
    objectKey: string;
    mediaType: StoryMediaType;
    duration?: number;
    caption?: string | null;
  }): Promise<StoryItem> {
    return apiRequest<StoryItem>('core', '/stories/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async publishStoryAsset(
    asset: MobileFileAsset,
    caption?: string | null
  ): Promise<StoryItem> {
    const contentType = normalizeAssetMime(asset);
    const contentLength = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 2048;
    const slot = await this.getUploadUrl(contentType, contentLength);
    await uploadPresignedAsset(slot, asset, useServerStore.getState().config);
    const mediaType: StoryMediaType = contentType.startsWith('video/') ? 'video' : 'image';
    return this.confirmStory({
      objectKey: slot.objectKey,
      mediaType,
      caption: caption?.trim() || null,
      duration: mediaType === 'video' ? 15 : 5,
    });
  },
};
