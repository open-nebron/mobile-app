import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequestMock = vi.fn();

vi.mock('../api-client', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

import {
  analyticsApi,
  getProfileShareUrl,
  isCreatorStudioEligible,
} from '../analytics-api';
import { profileApi } from '../profile-api';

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
});
