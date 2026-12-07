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
  computeDeltaPct,
  computeEngagementTotal,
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

  it('computes total engagement and percentage deltas cleanly', () => {
    expect(
      computeEngagementTotal({ likes: 10, comments: 5, shares: 2, saves: 3 })
    ).toBe(20);
    expect(computeDeltaPct(30, 20)).toBe(50);
    expect(computeDeltaPct(10, 0)).toBe(100);
    expect(computeDeltaPct(0, 0)).toBe(0);
  });

  it('requests Web-parity sub-analytics endpoints', async () => {
    apiRequestMock.mockResolvedValue([]);
    await analyticsApi.getPostsAnalytics('30d', 20);
    expect(apiRequestMock).toHaveBeenCalledWith(
      'core',
      '/analytics/me/posts?period=30d&limit=20'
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

  it('calls Web-parity settings endpoints for meta, verification, follow requests, hashtags, and scheduled reports', async () => {
    apiRequestMock.mockResolvedValue({});
    await profileApi.getMeta();
    await profileApi.getVerificationStatus();
    await profileApi.cancelVerificationRequest();
    await exploreApi.listOutgoingRequests(25);
    await exploreApi.cancelIncomingFollowRequest('req-9');
    await socialApi.listFollowedHashtags(50);
    await analyticsApi.getReportSchedules();
    await analyticsApi.updateReportSchedule('rep-1', { active: false });
    await analyticsApi.deleteReportSchedule('rep-1');

    expect(apiRequestMock).toHaveBeenCalledWith('core', '/meta');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/verification/status');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/verification/request', { method: 'DELETE' });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/me/follow-requests/sent?limit=25');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/me/follow-requests/req-9/cancel', {
      method: 'POST',
    });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/users/me/followed-hashtags?limit=50');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/analytics/me/reports/schedules');
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/analytics/me/reports/schedules/rep-1', {
      method: 'PUT',
      body: JSON.stringify({ active: false }),
    });
    expect(apiRequestMock).toHaveBeenCalledWith('core', '/analytics/me/reports/schedules/rep-1', {
      method: 'DELETE',
    });
  });
});
