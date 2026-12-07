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

export interface AnalyticsOverviewDeltas {
  followersGained?: number;
  reach?: number;
  impressions?: number;
  views?: number;
  profileVisits?: number;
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
  activityHeatmap?: number[][];
  bestPerformingDay: string | null;
  bestTimeToPost: number[];
  comparison?: AnalyticsOverviewResponse;
  deltas?: AnalyticsOverviewDeltas;
}

export interface PostAnalyticsRow {
  postId: string;
  preview: string;
  thumbnailUrl: string | null;
  createdAt: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  profileVisits: number;
  newFollowers: number;
  engagementRate: number;
}

export interface ReelAnalyticsRow {
  reelId: string;
  preview: string;
  thumbnailUrl: string | null;
  createdAt: string;
  views: number;
  uniqueViews: number;
  watchSeconds: number;
  avgWatchSeconds: number;
  completionRate: number;
  replays: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  newFollowers: number;
}

export interface StoryAnalyticsRow {
  storyId: string;
  preview: string;
  thumbnailUrl: string | null;
  mediaType: 'image' | 'video' | null;
  createdAt: string;
  uniqueViewers: number;
  totalViews: number;
  completionRate: number;
  tapsForward: number;
  tapsBack: number;
  exits: number;
  replies: number;
}

export interface HashtagPerformanceItem {
  tag: string;
  posts: number;
  impressions: number;
  reach: number;
  avgEngagementRate: number;
  avgLikes: number;
  avgComments: number;
  verdict: 'high' | 'medium' | 'low';
}

export interface BestTimeResponse {
  hours: Array<{ hour: number; count?: number; score?: number }>;
  top3Hours: number[];
  recommendation: string;
}

export interface AudienceSourcesResponse {
  sources: Array<{ source: string; newFollowers: number }>;
  topSource: string | null;
  trend: Array<{ date: string; source: string; count: number }>;
}

export interface AudienceActivityResponse {
  byHour: Array<{ hour: number; activeFollowers: number }>;
  byDayOfWeek: Array<{ day: string; activeFollowers: number }>;
  peakWindow?: { startHour: number; endHour: number; totalActive: number };
}

export interface AudienceGrowthResponse {
  daily: Array<{ date: string; totalFollowers: number; gained: number; lost: number }>;
}

export interface BlockedUser {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  blockedAt: string;
}
