import * as React from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Eye,
  FileText,
  Film,
  Flame,
  Hash,
  Lock,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton, ProfileSkeleton } from '@/components/ui/Skeleton';
import {
  ActivityHeatmapGrid,
  DailyBarChart,
  DeltaBadge,
} from '@/components/analytics/AnalyticsVisuals';
import {
  analyticsApi,
  computeDeltaPct,
  computeEngagementTotal,
  isCreatorStudioEligible,
} from '@/lib/analytics-api';
import { buildReelRoute } from '@/lib/reels-utils';
import { useProfile } from '@/hooks/useProfile';
import { useAppTheme } from '@/lib/theme';
import type {
  AnalyticsContentType,
  AnalyticsPeriod,
  OverviewTopContentItem,
} from '@/types';

type AnalyticsTab = 'overview' | 'posts' | 'reels' | 'stories' | 'audience' | 'hashtags';

const PERIODS: ReadonlyArray<{ key: AnalyticsPeriod; label: string }> = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
];

const TABS: ReadonlyArray<{ key: AnalyticsTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'posts', label: 'Posts' },
  { key: 'reels', label: 'Reels' },
  { key: 'stories', label: 'Stories' },
  { key: 'audience', label: 'Audience' },
  { key: 'hashtags', label: 'Hashtags' },
];

function shortDate(iso: string): string {
  try {
    return format(parseISO(iso), 'MMM d');
  } catch {
    return iso.slice(5, 10);
  }
}

function SpotlightCard({
  label,
  accentColor,
  item,
  icon,
  onPress,
}: {
  label: string;
  accentColor: string;
  item: OverviewTopContentItem | null;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  if (!item) {
    return (
      <Pressable
        onPress={onPress}
        className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1.5"
      >
        <View className="flex-row items-center gap-1.5">
          {icon}
          <Text style={{ color: accentColor }} className="font-mono text-xs font-medium">
            {label}
          </Text>
        </View>
        <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No {label.toLowerCase()} activity recorded in this period.
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2.5 active:opacity-80"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 min-w-0 gap-1">
          <View className="flex-row items-center gap-1.5">
            {icon}
            <Text style={{ color: accentColor }} className="font-mono text-xs font-medium">
              {label}
            </Text>
          </View>
          <Text
            className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface"
            numberOfLines={2}
          >
            {item.preview || `${item.contentType} #${item.contentId.slice(-6)}`}
          </Text>
        </View>
        {item.thumbnailUrl ? (
          <Image
            source={{ uri: item.thumbnailUrl }}
            className="w-12 h-12 rounded-md bg-light-surface-container dark:bg-dark-surface-container"
            resizeMode="cover"
          />
        ) : null}
      </View>

      <View className="flex-row items-center justify-between pt-0.5">
        <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {item.metrics.impressions} impr.
        </Text>
        <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {item.metrics.views} views
        </Text>
        <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {item.metrics.likes} likes
        </Text>
        <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {item.metrics.saves} saves
        </Text>
      </View>
    </Pressable>
  );
}

export default function AnalyticsDashboardScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const [period, setPeriod] = React.useState<AnalyticsPeriod>('30d');
  const [compare, setCompare] = React.useState(false);
  const [tab, setTab] = React.useState<AnalyticsTab>('overview');
  const [bestTimeFilter, setBestTimeFilter] = React.useState<'all' | AnalyticsContentType>('all');

  const eligible = isCreatorStudioEligible(profile);

  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview', period, compare],
    queryFn: () => analyticsApi.getOverview(period, compare),
    enabled: eligible,
  });

  const bestTimeQuery = useQuery({
    queryKey: ['analytics', 'best-time', period, bestTimeFilter],
    queryFn: () =>
      analyticsApi.getBestTime(bestTimeFilter === 'all' ? undefined : bestTimeFilter, period),
    enabled: eligible && tab === 'overview',
  });

  const sourcesQuery = useQuery({
    queryKey: ['analytics', 'sources', period],
    queryFn: () => analyticsApi.getAudienceSources(period),
    enabled: eligible && (tab === 'overview' || tab === 'audience'),
  });

  const activityQuery = useQuery({
    queryKey: ['analytics', 'audience-activity', period],
    queryFn: () => analyticsApi.getAudienceActivity(period),
    enabled: eligible && tab === 'audience',
  });

  const postsQuery = useQuery({
    queryKey: ['analytics', 'posts', period],
    queryFn: () => analyticsApi.getPostsAnalytics(period, 30),
    enabled: eligible && tab === 'posts',
  });

  const reelsQuery = useQuery({
    queryKey: ['analytics', 'reels', period],
    queryFn: () => analyticsApi.getReelsAnalytics(period, 30),
    enabled: eligible && tab === 'reels',
  });

  const storiesQuery = useQuery({
    queryKey: ['analytics', 'stories', period],
    queryFn: () => analyticsApi.getStoriesAnalytics(period, 30),
    enabled: eligible && tab === 'stories',
  });

  const hashtagsQuery = useQuery({
    queryKey: ['analytics', 'hashtags', period],
    queryFn: () => analyticsApi.getHashtagsAnalytics(period, 30),
    enabled: eligible && tab === 'hashtags',
  });

  if (profileLoading) {
    return (
      <Screen>
        <ProfileSkeleton />
      </Screen>
    );
  }

  if (!eligible) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Creator Analytics
          </Text>
        </View>
        <View className="flex-1 items-center justify-center px-8">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low mb-3">
            {profile?.isPrivate ? (
              <Lock size={24} color={palette.onSurfaceVariant} />
            ) : (
              <BarChart3 size={24} color={shared.storyUnviewed} />
            )}
          </View>
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface text-center">
            {profile?.isPrivate
              ? 'Analytics Unavailable for Private Accounts'
              : 'Creator Studio is Turned Off'}
          </Text>
          <Text className="mt-1.5 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-5">
            {profile?.isPrivate
              ? 'Switch your account to public and enable Creator Studio in Settings to view analytics.'
              : 'Opt in to Creator Studio in Settings to view your audience and content insights.'}
          </Text>
          <Pressable
            onPress={() => router.replace('/settings/creator-studio' as never)}
            style={{ backgroundColor: shared.storyUnviewed }}
            className="mt-5 px-5 py-2.5 rounded-full active:opacity-85"
          >
            <Text className="text-xs font-semibold text-dark-on-primary">
              Manage Creator Studio
            </Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const data = overviewQuery.data;
  const totalEngagement = computeEngagementTotal(data?.engagement);
  const prevTotalEngagement = computeEngagementTotal(data?.comparison?.engagement);
  const engagementDelta =
    compare && data?.comparison
      ? computeDeltaPct(totalEngagement, prevTotalEngagement)
      : undefined;

  const followerBars = (data?.dailyActivity ?? []).map((d) => ({
    label: shortDate(d.date),
    value: d.followersGained,
  }));

  const engagementBars = (data?.dailyActivity ?? []).map((d) => ({
    label: shortDate(d.date),
    value: d.engagement,
    secondaryValue: d.views,
  }));

  const refreshActiveTab = () => {
    void overviewQuery.refetch();
    if (tab === 'overview') void bestTimeQuery.refetch();
    if (tab === 'audience') {
      void sourcesQuery.refetch();
      void activityQuery.refetch();
    }
    if (tab === 'posts') void postsQuery.refetch();
    if (tab === 'reels') void reelsQuery.refetch();
    if (tab === 'stories') void storiesQuery.refetch();
    if (tab === 'hashtags') void hashtagsQuery.refetch();
  };

  return (
    <Screen edges={['top', 'bottom']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 bg-light-background dark:bg-dark-background">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Creator Analytics
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/settings/reports' as never)}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <CalendarClock size={16} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setCompare((prev) => !prev)}
            style={compare ? { backgroundColor: shared.storyUnviewed } : undefined}
            className={`px-3 py-1.5 rounded-full flex-row items-center gap-1.5 active:opacity-85 ${
              compare
                ? ''
                : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
            }`}
          >
            <ArrowLeftRight
              size={14}
              color={compare ? palette.onPrimary : shared.storyUnviewed}
            />
            <Text
              style={!compare ? { color: shared.storyUnviewed } : undefined}
              className={`text-xs font-semibold ${
                compare ? 'text-dark-on-primary' : ''
              }`}
            >
              Compare
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Period & Tabs */}
      <View className="px-4 pb-2.5 gap-2.5 bg-light-background dark:bg-dark-background">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1 p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low">
            {PERIODS.map((p) => {
              const active = period === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => setPeriod(p.key)}
                  className={`px-3 py-1 rounded-full ${
                    active
                      ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                      : ''
                  }`}
                >
                  <Text
                    className={`font-mono text-xs ${
                      active
                        ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={compare ? { color: shared.storyUnviewed } : undefined}
            className={`font-mono text-xs ${
              compare
                ? 'font-semibold'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {compare ? 'Comparing prior period' : 'vs prior period'}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                className={`rounded-full px-3.5 py-1.5 ${
                  active
                    ? ''
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-3"
        contentContainerStyle={{ paddingBottom: 44 }}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={refreshActiveTab}
            tintColor="#71717a"
          />
        }
      >
        {/* OVERVIEW TAB */}
        {tab === 'overview' ? (
          overviewQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : overviewQuery.isError || !data ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-3">
              <Text className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                {(overviewQuery.error as Error)?.message || 'Unable to load analytics right now.'}
              </Text>
              <Pressable
                onPress={() => void overviewQuery.refetch()}
                style={{ backgroundColor: shared.storyUnviewed }}
                className="px-4 py-2 rounded-full active:opacity-85"
              >
                <Text className="text-xs font-semibold text-dark-on-primary">Retry</Text>
              </Pressable>
            </View>
          ) : (
            <View className="gap-4">
              {/* 4 KPI Stat Cards */}
              <View className="flex-row flex-wrap justify-between gap-y-2.5">
                <View className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Users size={13} color={palette.onSurfaceVariant} />
                      <Text className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Followers
                      </Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.followersGained : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.followers.total}
                  </Text>
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.followers.gained >= 0 ? `+${data.followers.gained}` : data.followers.gained}{' '}
                    in {period}
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Eye size={13} color={palette.onSurfaceVariant} />
                      <Text className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Total Reach
                      </Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.reach : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.engagement.reach}
                  </Text>
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.engagement.impressions} impressions
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Flame size={13} color={palette.onSurfaceVariant} />
                      <Text className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Engagement
                      </Text>
                    </View>
                    <DeltaBadge pct={engagementDelta} />
                  </View>
                  <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                    {totalEngagement}
                  </Text>
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.engagement.likes} likes · {data.engagement.saves} saves
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <UserCheck size={13} color={palette.onSurfaceVariant} />
                      <Text className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Profile Visits
                      </Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.profileVisits : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.profileVisits}
                  </Text>
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.engagement.views} total views
                  </Text>
                </View>
              </View>

              {/* Secondary Engagement Breakdown */}
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row justify-between">
                <View className="flex-1 items-center gap-0.5">
                  <Text className="font-mono text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.engagement.likes}
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Likes
                  </Text>
                </View>
                <View className="flex-1 items-center gap-0.5">
                  <Text className="font-mono text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.engagement.comments}
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Comments
                  </Text>
                </View>
                <View className="flex-1 items-center gap-0.5">
                  <Text className="font-mono text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.engagement.shares}
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Shares
                  </Text>
                </View>
                <View className="flex-1 items-center gap-0.5">
                  <Text className="font-mono text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    {data.engagement.saves}
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Saves
                  </Text>
                </View>
              </View>

              {/* Daily Charts */}
              <DailyBarChart
                title="Follower Growth"
                subtitle={`New followers gained per day (${period})`}
                data={followerBars}
                primaryColor={shared.storyUnviewed}
                badgeText={sourcesQuery.data?.topSource ? `Top: ${sourcesQuery.data.topSource}` : null}
                legendPrimary="New followers"
              />

              <DailyBarChart
                title="Engagement & Views by Day"
                subtitle={
                  data.bestPerformingDay
                    ? `Best performing day: ${data.bestPerformingDay}`
                    : 'Interactions vs content views'
                }
                data={engagementBars}
                primaryColor={shared.storyUnviewed}
                secondaryColor={shared.infoBlue}
                legendPrimary="Interactions"
                legendSecondary="Views"
              />

              {/* Top Performing Content Spotlight */}
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between px-1">
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Top Performing Content
                  </Text>
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {data.content.posts}p · {data.content.reels}r · {data.content.stories}s
                  </Text>
                </View>
                <SpotlightCard
                  label="Top Post"
                  accentColor={shared.storyUnviewed}
                  item={data.topByType?.post ?? null}
                  icon={<FileText size={13} color={shared.storyUnviewed} />}
                  onPress={() => {
                    if (data.topByType?.post) {
                      router.push(`/posts/${data.topByType.post.contentId}` as never);
                    } else {
                      setTab('posts');
                    }
                  }}
                />
                <SpotlightCard
                  label="Top Reel"
                  accentColor={palette.secondary}
                  item={data.topByType?.reel ?? null}
                  icon={<Film size={13} color={palette.secondary} />}
                  onPress={() => setTab('reels')}
                />
                <SpotlightCard
                  label="Top Story"
                  accentColor={palette.tertiary}
                  item={data.topByType?.story ?? null}
                  icon={<Eye size={13} color={palette.tertiary} />}
                  onPress={() => setTab('stories')}
                />
              </View>

              {/* Best Time to Post Filter + 7x24 Heatmap */}
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5">
                  {(['all', 'post', 'reel', 'story'] as const).map((filterKey) => {
                    const active = bestTimeFilter === filterKey;
                    return (
                      <Pressable
                        key={filterKey}
                        onPress={() => setBestTimeFilter(filterKey)}
                        style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                        className={`rounded-full px-3 py-1 ${
                          active
                            ? ''
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-semibold capitalize ${
                            active
                              ? 'text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {filterKey}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <ActivityHeatmapGrid
                  matrix={data.activityHeatmap}
                  topHours={
                    bestTimeQuery.data?.top3Hours?.length
                      ? bestTimeQuery.data.top3Hours
                      : data.bestTimeToPost
                  }
                  recommendation={bestTimeQuery.data?.recommendation}
                />
              </View>
            </View>
          )
        ) : null}

        {/* POSTS TAB */}
        {tab === 'posts' ? (
          postsQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : (postsQuery.data ?? []).length === 0 ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-8 items-center">
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No post analytics in this period.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(postsQuery.data ?? []).map((row) => (
                <Pressable
                  key={row.postId}
                  onPress={() => router.push(`/posts/${row.postId}` as never)}
                  className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2 active:opacity-80"
                >
                  <Text
                    className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={2}
                  >
                    {row.preview || `Post #${row.postId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.impressions} impr
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.reach} reach
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.likes} likes
                    </Text>
                    <Text
                      style={{ color: shared.storyUnviewed }}
                      className="font-mono text-[11px] font-semibold"
                    >
                      {(row.engagementRate * 100).toFixed(1)}% eng
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : null}

        {/* REELS TAB */}
        {tab === 'reels' ? (
          reelsQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : (reelsQuery.data ?? []).length === 0 ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-8 items-center">
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No reel analytics in this period.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(reelsQuery.data ?? []).map((row) => (
                <Pressable
                  key={row.reelId}
                  onPress={() => router.push(buildReelRoute(row.reelId) as never)}
                  className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2 active:opacity-80"
                >
                  <Text
                    className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={2}
                  >
                    {row.preview || `Reel #${row.reelId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.views} views
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.avgWatchSeconds.toFixed(1)}s avg watch
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {Math.round(row.completionRate * 100)}% comp
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.likes} likes
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : null}

        {/* STORIES TAB */}
        {tab === 'stories' ? (
          storiesQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : (storiesQuery.data ?? []).length === 0 ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-8 items-center">
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No story analytics in this period.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(storiesQuery.data ?? []).map((row) => (
                <View
                  key={row.storyId}
                  className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2"
                >
                  <Text
                    className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={2}
                  >
                    {row.preview || `${row.mediaType || 'Story'} #${row.storyId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.uniqueViewers} viewers
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {Math.round(row.completionRate * 100)}% completed
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.replies} replies
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.exits} exits
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* AUDIENCE TAB */}
        {tab === 'audience' ? (
          sourcesQuery.isLoading || activityQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : (
            <View className="gap-4">
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Acquisition Sources
                </Text>
                {(sourcesQuery.data?.sources ?? []).length === 0 ? (
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No follow attribution events yet.
                  </Text>
                ) : (
                  (() => {
                    const sources = sourcesQuery.data?.sources ?? [];
                    const maxCount = Math.max(1, ...sources.map((s) => s.newFollowers));
                    const barColors = [shared.storyUnviewed, palette.secondary, palette.tertiary];
                    return sources.map((src, idx) => {
                      const barColor = barColors[idx % barColors.length];
                      return (
                        <View key={src.source} className="gap-1.5">
                          <View className="flex-row items-center justify-between">
                            <Text className="text-xs font-medium capitalize text-light-on-surface dark:text-dark-on-surface">
                              {src.source.replace(/_/g, ' ')}
                            </Text>
                            <Text style={{ color: barColor }} className="font-mono text-xs font-semibold">
                              +{src.newFollowers}
                            </Text>
                          </View>
                          <View className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                            <View
                              style={{
                                width: `${Math.max(8, (src.newFollowers / maxCount) * 100)}%`,
                                backgroundColor: barColor,
                              }}
                              className="h-full rounded-full"
                            />
                          </View>
                        </View>
                      );
                    });
                  })()
                )}
              </View>

              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Audience Activity by Day
                </Text>
                {(activityQuery.data?.byDayOfWeek ?? []).length === 0 ? (
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No weekly follower activity yet.
                  </Text>
                ) : (
                  <DailyBarChart
                    title="Weekly Distribution"
                    data={(activityQuery.data?.byDayOfWeek ?? []).map((d) => ({
                      label: d.day.toUpperCase(),
                      value: d.activeFollowers,
                    }))}
                    primaryColor={shared.storyUnviewed}
                  />
                )}
              </View>
            </View>
          )
        ) : null}

        {/* HASHTAGS TAB */}
        {tab === 'hashtags' ? (
          hashtagsQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : (hashtagsQuery.data?.hashtags ?? []).length === 0 ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-8 items-center gap-1.5">
              <Hash size={22} color={palette.onSurfaceVariant} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hashtagged posts in this period.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(hashtagsQuery.data?.hashtags ?? []).map((row) => (
                <Pressable
                  key={row.tag}
                  onPress={() => router.push(`/hashtag/${encodeURIComponent(row.tag)}` as never)}
                  className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-1.5 active:opacity-80"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                      #{row.tag}
                    </Text>
                    <View className="rounded-full px-2.5 py-0.5 bg-light-surface-container dark:bg-dark-surface-container">
                      <Text
                        style={{
                          color:
                            row.verdict === 'high'
                              ? shared.storyUnviewed
                              : row.verdict === 'low'
                                ? palette.secondary
                                : palette.onSurfaceVariant,
                        }}
                        className="font-mono text-[11px] font-semibold capitalize"
                      >
                        {row.verdict}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center justify-between">
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.posts} posts
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.impressions} impr
                    </Text>
                    <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {row.reach} reach
                    </Text>
                    <Text className="font-mono text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {(row.avgEngagementRate * 100).toFixed(1)}% eng
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : null}
      </ScrollView>
    </Screen>
  );
}
