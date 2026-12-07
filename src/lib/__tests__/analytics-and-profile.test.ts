import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequestMock = vi.fn();

vi.mock('../api-client', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

import {
  analyticsApi,
  getProfileShareUrl,
  isCreatorStudioEligible,
} from '../analytics-api';
import { exploreApi } from '../explore-api';
import { locationApi } from '../location-api';
import { profileApi } from '../profile-api';
import { socialApi } from '../social-api';

describe('analytics & profile gating', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it('enforces Creator Studio opt-in and disables for private accounts', () => {
    expect(isCreatorStudioEligible(null)).toBe(false);
    expect(isCreatorStudioEligible({ enableCreatorStudio: false, isPrivate: false })).toBe(false);
    expect(isCreatorStudioEligible({ enableCreatorStudio: true, isPrivate: true })).toBe(false);
    expect(isCreatorStudioEligible({ enableCreatorStudio: true, isPrivate: false })).toBe(true);
  });

  it('generates opaque userId QR URLs for private profiles and handle URLs for public profiles', () => {
    expect(
      getProfileShareUrl(
        { userId: 'u-123', username: 'rishabh', isPrivate: false },
        { mode: 'gateway', gatewayUrl: 'https://demo.trycloudflare.com/', directHost: 'localhost' }
      )
    ).toBe('https://demo.trycloudflare.com/rishabh');

    expect(
      getProfileShareUrl(
        { userId: 'u-123', username: 'rishabh', isPrivate: true },
        { mode: 'gateway', gatewayUrl: 'https://demo.trycloudflare.com', directHost: 'localhost' }
      )
    ).toBe('https://demo.trycloudflare.com/u/u-123');
  });

  it('requests analytics overview with period and compare params', async () => {
    apiRequestMock.mockResolvedValue({ period: '7d' });
    await analyticsApi.getOverview('7d', true);
    expect(apiRequestMock).toHaveBeenCalledWith(
      'core',
      '/analytics/me/overview?period=7d&compare=true'
    );
  });

  it('unwraps blocked users from core relationships route', async () => {
    apiRequestMock.mockResolvedValue({ blocked: [{ userId: 'u2', username: 'bob' }] });
    const blocked = await profileApi.getBlockedUsers();
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/relationships/blocked');
    expect(blocked).toHaveLength(1);
    expect(blocked[0].username).toBe('bob');
  });

  it('calls Web-parity profile stats, liked posts, banner, and profile location endpoints', async () => {
    apiRequestMock.mockResolvedValue({});
    await exploreApi.getMyStats();
    await exploreApi.getUserStats('u-99');
    await socialApi.getMyLikedPosts({ limit: 20 });
    await profileApi.getAvatarUploadUrl('image/jpeg', 2048);
    await profileApi.getBannerUploadUrl('image/png', 4096);
    await profileApi.deleteBanner();
    await locationApi.getProfileLocation('u-99');

    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/me/stats');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/u-99/stats');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/me/likes?limit=20');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/me/avatar/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'image/jpeg', contentLength: 2048 }),
    });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/me/banner/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'image/png', contentLength: 4096 }),
    });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/me/banner', { method: 'DELETE' });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/location/profile/u-99');
  });
});
