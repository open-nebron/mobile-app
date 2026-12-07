import { apiRequest } from './api-client';

export type LiveStreamCategory = 'gaming' | 'music' | 'talk' | 'education' | 'other';
export type LiveStreamAudience = 'everyone' | 'followers';
export type LiveStreamStatus = 'scheduled' | 'live' | 'ended';
export type LiveStreamIngestType = 'rtmp' | 'whip';
export type LiveStreamEndReason = 'host_ended' | 'livekit_closed' | 'max_duration' | 'error';

export interface LiveRecentViewerSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface LiveStreamSummaryStats {
  durationSeconds: number;
  peakViewerCount: number;
  chatMessagesCount: number;
  newFollowersCount: number;
  heartsCount: number;
  topSupporter: (LiveRecentViewerSummary & { hearts: number }) | null;
}

export interface LiveHostSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
  isPrivate: boolean;
}

export interface LiveStreamDTO {
  id: string;
  hostId: string;
  title: string;
  category: LiveStreamCategory;
  audience?: LiveStreamAudience;
  thumbnailUrl?: string | null;
  roomName: string;
  status: LiveStreamStatus;
  ingestType: LiveStreamIngestType;
  startedAt: string | null;
  endedAt: string | null;
  viewerCount: number;
  peakViewerCount: number;
  durationSeconds: number;
  endedBy: string | null;
  endReason: LiveStreamEndReason | null;
  createdAt: string;
  host: LiveHostSummary | null;
  isFollowingHost?: boolean;
  isMutedInChat?: boolean;
  ingressConnected?: boolean;
  recentViewers?: LiveRecentViewerSummary[];
  summary?: LiveStreamSummaryStats;
  rtmpUrl?: string;
  streamKey?: string;
  whipUrl?: string;
}

export interface LiveChatMessageDTO {
  id: string;
  streamId: string;
  userId: string;
  body: string;
  createdAt: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

export interface CreateLiveStreamResponse {
  id: string;
  roomName: string;
  ingestType: LiveStreamIngestType;
  rtmpUrl?: string;
  streamKey?: string;
  whipUrl?: string;
  token?: string;
  livekitUrl?: string;
}

export function formatCompactViewerCount(count: number): string {
  const safe = Math.max(0, Math.floor(count || 0));
  if (safe < 1000) return String(safe);
  if (safe < 10_000) {
    return `${(safe / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  if (safe < 1_000_000) {
    return `${Math.round(safe / 1000)}K`;
  }
  return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

export const liveApi = {
  async listStreams(params?: {
    status?: 'live' | 'ended' | 'all';
    category?: LiveStreamCategory;
    limit?: number;
  }): Promise<LiveStreamDTO[]> {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.category) sp.set('category', params.category);
    if (params?.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    const res = await apiRequest<{ streams: LiveStreamDTO[] }>('core', `/live/streams${q}`);
    return res.streams || [];
  },

  async listUserStreams(userId: string, limit = 20): Promise<LiveStreamDTO[]> {
    const res = await apiRequest<{ streams: LiveStreamDTO[] }>(
      'core',
      `/users/${encodeURIComponent(userId)}/live-streams?limit=${limit}`
    );
    return res.streams || [];
  },

  async getStream(streamId: string): Promise<LiveStreamDTO> {
    const res = await apiRequest<{ stream: LiveStreamDTO }>(
      'core',
      `/live/streams/${encodeURIComponent(streamId)}`
    );
    return res.stream;
  },

  async getWatchToken(streamId: string): Promise<{
    token: string;
    roomName: string;
    livekitUrl: string;
  }> {
    return apiRequest('core', `/live/streams/${encodeURIComponent(streamId)}/watch-token`);
  },

  async createStream(input: {
    title: string;
    category: LiveStreamCategory;
    ingestType: LiveStreamIngestType;
    audience?: LiveStreamAudience;
    thumbnailUrl?: string | null;
  }): Promise<CreateLiveStreamResponse> {
    return apiRequest<CreateLiveStreamResponse>('core', '/live/streams', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async goLive(
    streamId: string,
    options?: { notifyFollowers?: boolean }
  ): Promise<void> {
    await apiRequest<void>('core', `/live/streams/${encodeURIComponent(streamId)}/go-live`, {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    });
  },

  async endStream(streamId: string, reason?: LiveStreamEndReason): Promise<void> {
    await apiRequest<void>('core', `/live/streams/${encodeURIComponent(streamId)}/end`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },

  async listChat(
    streamId: string,
    params?: { before?: string; limit?: number }
  ): Promise<{ messages: LiveChatMessageDTO[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params?.before) sp.set('before', params.before);
    if (params?.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    const res = await apiRequest<{ messages: LiveChatMessageDTO[]; hasMore: boolean }>(
      'core',
      `/live/streams/${encodeURIComponent(streamId)}/chat${q}`
    );
    return {
      messages: res.messages || [],
      hasMore: Boolean(res.hasMore),
    };
  },

  async postChat(streamId: string, body: string): Promise<LiveChatMessageDTO> {
    const res = await apiRequest<{ message: LiveChatMessageDTO }>(
      'core',
      `/live/streams/${encodeURIComponent(streamId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    );
    return res.message;
  },
};
