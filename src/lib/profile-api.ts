import type {
  ConfirmUploadResponse,
  PresignedUploadSlot,
  UserPrivacy,
  UserProfile,
} from '@/types';
import { apiRequest } from './api-client';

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

  async getAvatarUploadUrl(mimeType: string, sizeBytes: number): Promise<PresignedUploadSlot> {
    return apiRequest<PresignedUploadSlot>('core', '/me/avatar/upload-url', {
      method: 'POST',
      body: JSON.stringify({ mimeType, sizeBytes }),
    });
  },

  async confirmAvatarUpload(objectKey: string): Promise<ConfirmUploadResponse> {
    return apiRequest<ConfirmUploadResponse>('core', '/me/avatar/confirm', {
      method: 'POST',
      body: JSON.stringify({ objectKey }),
    });
  },
};
