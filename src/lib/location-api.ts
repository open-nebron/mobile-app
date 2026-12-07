import type { ProfileLocationData } from '@/types';
import { ApiError, apiRequest } from './api-client';

export type LiveDurationMinutes = 15 | 60 | 480;

export function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export const locationApi = {
  async shareStaticLocation(input: {
    conversationId: string;
    lat: number;
    lng: number;
    accuracy?: number;
  }): Promise<{
    shareId: string;
    messageId: string;
    lat: number;
    lng: number;
    accuracy: number;
  }> {
    return apiRequest('core', '/location/share-static', {
      method: 'POST',
      body: JSON.stringify({
        conversationId: input.conversationId,
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        accuracy: input.accuracy ?? 50,
      }),
    });
  },

  async shareLiveLocation(input: {
    conversationId: string;
    lat: number;
    lng: number;
    accuracy?: number;
    durationMinutes: LiveDurationMinutes;
  }): Promise<{
    shareId: string;
    messageId: string;
    liveUntil: string;
    lat: number;
    lng: number;
    accuracy: number;
  }> {
    return apiRequest('core', '/location/share-live', {
      method: 'POST',
      body: JSON.stringify({
        conversationId: input.conversationId,
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        accuracy: input.accuracy ?? 50,
        durationMinutes: input.durationMinutes,
      }),
    });
  },

  async getProfileLocation(userId: string): Promise<ProfileLocationData | null> {
    try {
      return await apiRequest<ProfileLocationData>(
        'core',
        `/location/profile/${encodeURIComponent(userId)}`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
        return null;
      }
      throw err;
    }
  },

  async setProfileLocation(input: {
    lat: number;
    lng: number;
    city?: string | null;
    country?: string | null;
  }): Promise<ProfileLocationData> {
    const res = await apiRequest<{ location: ProfileLocationData }>('core', '/location/profile', {
      method: 'POST',
      body: JSON.stringify({
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        city: input.city ?? undefined,
        country: input.country ?? undefined,
      }),
    });
    return res.location;
  },

  async removeProfileLocation(): Promise<void> {
    await apiRequest<void>('core', '/location/profile', { method: 'DELETE' });
  },
};
