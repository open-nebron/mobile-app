import type {
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
  ReportScheduleItem,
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
