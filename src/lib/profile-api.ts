import type {
  BlockedUser,
  ConfirmUploadResponse,
  MetaResponse,
  PresignedUploadSlot,
  UserPrivacy,
  UserProfile,
  VerificationCategory,
  VerificationStatusResponse,
} from '@/types';
import { apiRequest } from './api-client';
import { normalizeAssetMime, uploadPresignedAsset, type MobileFileAsset } from './upload-helper';
import { useServerStore } from '@/stores/server-store';

export const profileApi = {
  async getProfile(): Promise<UserProfile> {
    return apiRequest<UserProfile>('core', '/me');
  },

  async updateProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    return apiRequest<UserProfile>('core', '/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async checkUsername(
    username: string
  ): Promise<{ available: boolean; reason?: 'taken' | 'reserved' | 'invalid_format' }> {
    return apiRequest('core', `/username/check?username=${encodeURIComponent(username)}`);
  },

  async updateUsername(username: string): Promise<{ username: string }> {
    return apiRequest('core', '/me/username', {
      method: 'PATCH',
      body: JSON.stringify({ username }),
    });
  },

  async getPrivacy(): Promise<UserPrivacy> {
    return apiRequest<UserPrivacy>('core', '/me/privacy');
  },

  async updatePrivacy(patch: Partial<UserPrivacy>): Promise<UserPrivacy> {
    return apiRequest<UserPrivacy>('core', '/me/privacy', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getPublicProfile(username: string): Promise<UserProfile> {
    return apiRequest<UserProfile>('core', `/users/by-username/${encodeURIComponent(username)}`);
  },

  async getUserById(userId: string): Promise<UserProfile> {
    return apiRequest<UserProfile>('core', `/users/${encodeURIComponent(userId)}`);
  },

  async getAvatarUploadUrl(contentType: string, contentLength: number): Promise<PresignedUploadSlot> {
    return apiRequest<PresignedUploadSlot>('core', '/me/avatar/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentLength }),
    });
  },

  async confirmAvatarUpload(objectKey: string): Promise<ConfirmUploadResponse> {
    return apiRequest<ConfirmUploadResponse>('core', '/me/avatar/confirm', {
      method: 'POST',
      body: JSON.stringify({ objectKey }),
    });
  },

  async uploadAvatarAsset(asset: MobileFileAsset): Promise<ConfirmUploadResponse> {
    const contentType = normalizeAssetMime(asset);
    const contentLength = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 1024;
    const slot = await this.getAvatarUploadUrl(contentType, contentLength);
    await uploadPresignedAsset(slot, asset, useServerStore.getState().config);
    return this.confirmAvatarUpload(slot.objectKey);
  },

  async getBannerUploadUrl(contentType: string, contentLength: number): Promise<PresignedUploadSlot> {
    return apiRequest<PresignedUploadSlot>('core', '/me/banner/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentLength }),
    });
  },

  async confirmBannerUpload(objectKey: string): Promise<ConfirmUploadResponse> {
    return apiRequest<ConfirmUploadResponse>('core', '/me/banner/confirm', {
      method: 'POST',
      body: JSON.stringify({ objectKey }),
    });
  },

  async uploadBannerAsset(asset: MobileFileAsset): Promise<ConfirmUploadResponse> {
    const contentType = normalizeAssetMime(asset);
    const contentLength = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 1024;
    const slot = await this.getBannerUploadUrl(contentType, contentLength);
    await uploadPresignedAsset(slot, asset, useServerStore.getState().config);
    return this.confirmBannerUpload(slot.objectKey);
  },

  async deleteBanner(): Promise<void> {
    await apiRequest<void>('core', '/me/banner', { method: 'DELETE' });
  },

  async getBlockedUsers(): Promise<BlockedUser[]> {
    const res = await apiRequest<{ blocked: BlockedUser[] }>('core', '/relationships/blocked');
    return res.blocked || [];
  },

  async blockUser(userId: string): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/block`, {
      method: 'POST',
    });
  },

  async unblockUser(userId: string): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/block`, {
      method: 'DELETE',
    });
  },

  async getMeta(): Promise<MetaResponse> {
    return apiRequest<MetaResponse>('core', '/meta');
  },

  async getVerificationStatus(): Promise<VerificationStatusResponse> {
    return apiRequest<VerificationStatusResponse>('core', '/verification/status');
  },

  async requestVerification(payload: {
    category: VerificationCategory;
    reason: string;
    documentUrl?: string | null;
  }): Promise<{ id: string; status: 'pending'; createdAt: string }> {
    return apiRequest('core', '/verification/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async cancelVerificationRequest(): Promise<void> {
    await apiRequest<void>('core', '/verification/request', { method: 'DELETE' });
  },
};
