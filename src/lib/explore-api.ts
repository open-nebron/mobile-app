import type {
  ExploreSuggestionItem,
  IncomingFollowRequestItem,
  OutgoingFollowRequestItem,
  Post,
  ReelItem,
  UserProfileStats,
} from '@/types';
import { apiRequest } from './api-client';

export const exploreApi = {
  async getTrending(params: {
    type?: 'posts' | 'reels';
    period?: '24h' | '7d' | '30d';
    limit?: number;
  } = {}): Promise<{ items: Array<Post | ReelItem> }> {
    const sp = new URLSearchParams();
    if (params.type) sp.set('type', params.type);
    if (params.period) sp.set('period', params.period);
    if (params.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<{ items: Array<Post | ReelItem> }>('core', `/explore/trending${q}`);
  },

  async getSuggestions(limit: number = 12): Promise<ExploreSuggestionItem[]> {
    return apiRequest<ExploreSuggestionItem[]>(
      'core',
      `/explore/suggestions?limit=${limit}`
    );
  },

  async searchSocial(params: {
    q: string;
    type?: 'posts' | 'reels';
    limit?: number;
  }): Promise<{ items: Array<Post | ReelItem>; total?: number }> {
    const sp = new URLSearchParams({ q: params.q.trim() });
    if (params.type) sp.set('type', params.type);
    if (params.limit) sp.set('limit', String(params.limit));
    return apiRequest<{ items: Array<Post | ReelItem>; total?: number }>(
      'core',
      `/search/social?${sp.toString()}`
    );
  },

  async listIncomingRequests(
    limit: number = 30
  ): Promise<{ data: IncomingFollowRequestItem[]; hasMore?: boolean }> {
    return apiRequest('core', `/users/me/follow-requests?limit=${limit}`);
  },

  async approveFollowRequest(requestId: string): Promise<void> {
    await apiRequest(
      'core',
      `/users/me/follow-requests/${encodeURIComponent(requestId)}/approve`,
      { method: 'POST' }
    );
  },

  async declineFollowRequest(requestId: string): Promise<void> {
    await apiRequest(
      'core',
      `/users/me/follow-requests/${encodeURIComponent(requestId)}`,
      { method: 'DELETE' }
    );
  },

  async listOutgoingRequests(
    limit: number = 30
  ): Promise<{ data: OutgoingFollowRequestItem[]; hasMore?: boolean }> {
    return apiRequest('core', `/users/me/follow-requests/sent?limit=${limit}`);
  },

  async cancelIncomingFollowRequest(requestId: string): Promise<void> {
    await apiRequest(
      'core',
      `/users/me/follow-requests/${encodeURIComponent(requestId)}/cancel`,
      { method: 'POST' }
    );
  },

  async getMyStats(): Promise<UserProfileStats> {
    return apiRequest<UserProfileStats>('core', '/users/me/stats');
  },

  async getUserStats(userId: string): Promise<UserProfileStats> {
    return apiRequest<UserProfileStats>(
      'core',
      `/users/${encodeURIComponent(userId)}/stats`
    );
  },
};
