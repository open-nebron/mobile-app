export type AnalyticsPeriod = '7d' | '30d' | '90d';
export type AnalyticsContentType = 'post' | 'reel' | 'story';

export interface OverviewTopContentItem {
  contentType: AnalyticsContentType;
  contentId: string;
  preview: string;
  thumbnailUrl?: string | null;
  metrics: {
    impressions: number;
    reach: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    engagementScore: number;
  };
}

export interface OverviewDailyActivityPoint {
  date: string;
  followersGained: number;
  impressions: number;
  reach: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  engagement: number;
}

export interface AnalyticsOverviewResponse {
  period: AnalyticsPeriod;
  from?: string;
  to?: string;
  followers: { total: number; gained: number };
  profileVisits: number;
  content: { posts: number; reels: number; stories: number };
  engagement: {
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    views: number;
    impressions: number;
    reach: number;
  };
  topContent: OverviewTopContentItem[];
  topByType: {
    post: OverviewTopContentItem | null;
    reel: OverviewTopContentItem | null;
    story: OverviewTopContentItem | null;
  };
  dailyActivity: OverviewDailyActivityPoint[];
  bestPerformingDay: string | null;
  bestTimeToPost: number[];
}

export interface BlockedUser {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  blockedAt: string;
}
