import { apiRequest } from './api-client';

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
};
