import type {
  AnalyticsContentType,
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
  AudienceActivityResponse,
  AudienceGrowthResponse,
  AudienceSourcesResponse,
  BestTimeResponse,
  HashtagPerformanceItem,
  PostAnalyticsRow,
  ReelAnalyticsRow,
  ReportScheduleItem,
  StoryAnalyticsRow,
  UserProfile,
} from '@/types';
import { apiRequest } from './api-client';
import type { ServerConfig } from './server-config';

export function isCreatorStudioEligible(
  profile?: Pick<UserProfile, 'enableCreatorStudio' | 'isPrivate'> | null
): boolean {
  return Boolean(profile?.enableCreatorStudio && !profile?.isPrivate);
}

export function getProfileShareUrl(
  profile: Pick<UserProfile, 'userId' | 'username' | 'isPrivate'>,
  serverConfig?: Pick<ServerConfig, 'mode' | 'gatewayUrl' | 'directHost'>
): string {
  const base = (
    serverConfig?.mode === 'gateway' && serverConfig.gatewayUrl
      ? serverConfig.gatewayUrl
      : 'https://nebron.com'
  ).replace(/\/+$/, '');
  if (profile.isPrivate) {
    return `${base}/u/${encodeURIComponent(profile.userId)}`;
  }
  return `${base}/${encodeURIComponent(profile.username)}`;
}

export function computeEngagementTotal(
  engagement?: Pick<
    AnalyticsOverviewResponse['engagement'],
    'likes' | 'comments' | 'shares' | 'saves'
  > | null
): number {
  if (!engagement) return 0;
  return (
    (engagement.likes || 0) +
    (engagement.comments || 0) +
    (engagement.shares || 0) +
    (engagement.saves || 0)
  );
}

export function computeDeltaPct(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export const analyticsApi = {
  async recordImpression(payload: {
    contentType: 'post' | 'reel' | 'story';
    contentId: string;
    source: 'feed' | 'profile' | 'explore' | 'shared' | 'hashtag' | 'recommendations';
  }): Promise<void> {
    return apiRequest<void>('core', '/analytics/impression', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getOverview(
    period: AnalyticsPeriod = '30d',
    compare = false
  ): Promise<AnalyticsOverviewResponse> {
    const qs = new URLSearchParams({ period });
    if (compare) qs.set('compare', 'true');
    return apiRequest<AnalyticsOverviewResponse>(
      'core',
      `/analytics/me/overview?${qs.toString()}`
    );
  },

  async getPostsAnalytics(period: AnalyticsPeriod = '30d', limit = 30): Promise<PostAnalyticsRow[]> {
    const qs = new URLSearchParams({ period, limit: String(limit) });
    return apiRequest<PostAnalyticsRow[]>('core', `/analytics/me/posts?${qs.toString()}`);
  },

  async getReelsAnalytics(period: AnalyticsPeriod = '30d', limit = 30): Promise<ReelAnalyticsRow[]> {
    const qs = new URLSearchParams({ period, limit: String(limit) });
    return apiRequest<ReelAnalyticsRow[]>('core', `/analytics/me/reels?${qs.toString()}`);
  },

  async getStoriesAnalytics(
    period: AnalyticsPeriod = '30d',
    limit = 30
  ): Promise<StoryAnalyticsRow[]> {
    const qs = new URLSearchParams({ period, limit: String(limit) });
    return apiRequest<StoryAnalyticsRow[]>('core', `/analytics/me/stories?${qs.toString()}`);
  },

  async getHashtagsAnalytics(
    period: AnalyticsPeriod = '30d',
    limit = 30
  ): Promise<{ hashtags: HashtagPerformanceItem[] }> {
    const qs = new URLSearchParams({ period, limit: String(limit) });
    return apiRequest<{ hashtags: HashtagPerformanceItem[] }>(
      'core',
      `/analytics/me/hashtags?${qs.toString()}`
    );
  },

  async getBestTime(
    contentType?: AnalyticsContentType,
    period: AnalyticsPeriod = '30d'
  ): Promise<BestTimeResponse> {
    const qs = new URLSearchParams({ period });
    if (contentType) qs.set('contentType', contentType);
    return apiRequest<BestTimeResponse>('core', `/analytics/me/best-time?${qs.toString()}`);
  },

  async getAudienceSources(period: AnalyticsPeriod = '30d'): Promise<AudienceSourcesResponse> {
    const qs = new URLSearchParams({ period });
    return apiRequest<AudienceSourcesResponse>(
      'core',
      `/analytics/me/audience/sources?${qs.toString()}`
    );
  },

  async getAudienceActivity(period: AnalyticsPeriod = '30d'): Promise<AudienceActivityResponse> {
    const qs = new URLSearchParams({ period });
    return apiRequest<AudienceActivityResponse>(
      'core',
      `/analytics/me/audience/activity?${qs.toString()}`
    );
  },

  async getAudienceGrowth(period: AnalyticsPeriod = '30d'): Promise<AudienceGrowthResponse> {
    const qs = new URLSearchParams({ period });
    return apiRequest<AudienceGrowthResponse>(
      'core',
      `/analytics/me/audience/growth?${qs.toString()}`
    );
  },

  async getReportSchedules(): Promise<{ schedules: ReportScheduleItem[] }> {
    return apiRequest<{ schedules: ReportScheduleItem[] }>(
      'core',
      '/analytics/me/reports/schedules'
    );
  },

  async createReportSchedule(payload: {
    scheduleType: 'weekly' | 'monthly';
    dayOfWeek?: string;
    dayOfMonth?: number;
    timeOfDay: string;
    timezone: string;
    email: string;
  }): Promise<{ schedule: ReportScheduleItem }> {
    return apiRequest<{ schedule: ReportScheduleItem }>(
      'core',
      '/analytics/me/reports/schedules',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  async updateReportSchedule(
    id: string,
    payload: { active?: boolean }
  ): Promise<{ schedule: ReportScheduleItem }> {
    return apiRequest<{ schedule: ReportScheduleItem }>(
      'core',
      `/analytics/me/reports/schedules/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    );
  },

  async deleteReportSchedule(id: string): Promise<void> {
    await apiRequest<void>(
      'core',
      `/analytics/me/reports/schedules/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },
};
