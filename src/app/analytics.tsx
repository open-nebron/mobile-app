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
  BarChart3,
  Bookmark,
  CalendarClock,
  Eye,
  FileText,
  Film,
  Flame,
  Hash,
  Heart,
  Lock,
  MessageCircle,
  Radio,
  Share2,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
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
  item,
  icon,
  onPress,
}: {
  label: string;
  item: OverviewTopContentItem | null;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  if (!item) {
    return (
      <Pressable
        onPress={onPress}
        className="rounded-2xl bg-zinc-100/70 dark:bg-zinc-900/70 p-3.5 gap-2"
      >
        <View className="flex-row items-center gap-1.5">
          {icon}
          <Text className="text-xs font-semibold text-zinc-500">{label}</Text>
        </View>
        <Text className="text-xs text-zinc-500">
          No {label.toLowerCase()} activity recorded in this period.
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-2.5 active:opacity-80"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 min-w-0 gap-1">
          <View className="flex-row items-center gap-1.5">
            {icon}
            <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex-1">
              {label}
            </Text>
          </View>
          <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100" numberOfLines={2}>
            {item.preview || `${item.contentType} #${item.contentId.slice(-6)}`}
          </Text>
        </View>
        {item.thumbnailUrl ? (
          <Image
            source={{ uri: item.thumbnailUrl }}
            className="w-12 h-12 rounded-xl bg-zinc-200 dark:bg-zinc-800"
            resizeMode="cover"
          />
        ) : null}
      </View>

      <View className="flex-row items-center justify-between pt-1">
        <Text className="text-[11px] text-zinc-500">{item.metrics.impressions} impr.</Text>
        <Text className="text-[11px] text-zinc-500">{item.metrics.views} views</Text>
        <Text className="text-[11px] text-zinc-500">{item.metrics.likes} likes</Text>
        <Text className="text-[11px] text-zinc-500">{item.metrics.saves} saves</Text>
      </View>
    </Pressable>
  );
}

export default function AnalyticsDashboardScreen() {
  const router = useRouter();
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
        <View className="flex-row items-center gap-3 px-4 py-3 bg-white dark:bg-zinc-950">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Creator Studio
          </Text>
        </View>
        <View className="flex-1 items-center justify-center px-8">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-900 mb-3">
            {profile?.isPrivate ? (
              <Lock size={24} color="#71717a" />
            ) : (
              <BarChart3 size={24} color="#71717a" />
            )}
          </View>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100 text-center">
            {profile?.isPrivate
              ? 'Analytics Unavailable for Private Accounts'
              : 'Creator Studio is Turned Off'}
          </Text>
          <Text className="mt-1.5 text-xs text-zinc-500 text-center leading-5">
            {profile?.isPrivate
              ? 'Switch your account to public and enable Creator Studio in Settings to view analytics.'
              : 'Opt in to Creator Studio in Settings to view your audience and content insights.'}
          </Text>
          <Button
            className="mt-5"
            title="Manage Creator Studio"
            onPress={() => router.replace('/settings/creator-studio' as never)}
          />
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
      <View className="flex-row items-center justify-between px-4 py-3 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Creator Studio
            </Text>
            <Text className="text-[11px] text-zinc-500">Reach, growth & content insights</Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/settings/reports' as never)}
            className="flex-row items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5"
          >
            <CalendarClock size={13} color="#a1a1aa" />
            <Text className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Reports</Text>
          </Pressable>
        </View>
      </View>

      {/* Period & Compare Controls + Tabs */}
      <View className="px-4 pb-2.5 gap-2.5 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-1.5 flex-1">
            {PERIODS.map((p) => {
              const active = period === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => setPeriod(p.key)}
                  className={`flex-1 rounded-xl py-2 items-center ${
                    active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                    }`}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row items-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3 py-1">
            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Compare</Text>
            <ToggleSwitch value={compare} onValueChange={setCompare} />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                className={`rounded-full px-3.5 py-1.5 ${
                  active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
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
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-6 items-center gap-3">
              <Text className="text-sm text-zinc-500 text-center">
                {(overviewQuery.error as Error)?.message || 'Unable to load analytics right now.'}
              </Text>
              <Button size="sm" title="Retry" onPress={() => void overviewQuery.refetch()} />
            </View>
          ) : (
            <View className="gap-4">
              {/* 4 KPI Stat Cards */}
              <View className="flex-row flex-wrap gap-2.5">
                <View className="w-[48.5%] rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Users size={13} color="#a1a1aa" />
                      <Text className="text-xs text-zinc-500">Followers</Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.followersGained : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {data.followers.total}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {data.followers.gained >= 0 ? `+${data.followers.gained}` : data.followers.gained}{' '}
                    in {period}
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Eye size={13} color="#a1a1aa" />
                      <Text className="text-xs text-zinc-500">Total Reach</Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.reach : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {data.engagement.reach}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {data.engagement.impressions} impressions
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <Flame size={13} color="#a1a1aa" />
                      <Text className="text-xs text-zinc-500">Engagement</Text>
                    </View>
                    <DeltaBadge pct={engagementDelta} />
                  </View>
                  <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {totalEngagement}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {data.engagement.likes} likes · {data.engagement.saves} saves
                  </Text>
                </View>

                <View className="w-[48.5%] rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-1">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <UserCheck size={13} color="#a1a1aa" />
                      <Text className="text-xs text-zinc-500">Profile Visits</Text>
                    </View>
                    <DeltaBadge pct={compare ? data.deltas?.profileVisits : undefined} />
                  </View>
                  <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {data.profileVisits}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {data.engagement.views} total views
                  </Text>
                </View>
              </View>

              {/* Secondary Engagement Breakdown */}
              <View className="flex-row flex-wrap gap-2">
                <View className="w-[48.5%] rounded-xl bg-zinc-100/70 dark:bg-zinc-900/80 px-3 py-2.5 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Heart size={13} color="#f43f5e" />
                    <Text className="text-xs text-zinc-500">Likes</Text>
                  </View>
                  <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {data.engagement.likes}
                  </Text>
                </View>
                <View className="w-[48.5%] rounded-xl bg-zinc-100/70 dark:bg-zinc-900/80 px-3 py-2.5 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <MessageCircle size={13} color="#3b82f6" />
                    <Text className="text-xs text-zinc-500">Comments</Text>
                  </View>
                  <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {data.engagement.comments}
                  </Text>
                </View>
                <View className="w-[48.5%] rounded-xl bg-zinc-100/70 dark:bg-zinc-900/80 px-3 py-2.5 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Share2 size={13} color="#10b981" />
                    <Text className="text-xs text-zinc-500">Shares</Text>
                  </View>
                  <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {data.engagement.shares}
                  </Text>
                </View>
                <View className="w-[48.5%] rounded-xl bg-zinc-100/70 dark:bg-zinc-900/80 px-3 py-2.5 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Bookmark size={13} color="#f59e0b" />
                    <Text className="text-xs text-zinc-500">Saves</Text>
                  </View>
                  <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {data.engagement.saves}
                  </Text>
                </View>
              </View>

              {/* Daily Charts */}
              <DailyBarChart
                title="Follower Growth"
                subtitle={`New followers gained per day (${period})`}
                data={followerBars}
                primaryColor="#6366f1"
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
                primaryColor="#14b8a6"
                secondaryColor="#8b5cf6"
                legendPrimary="Interactions"
                legendSecondary="Views"
              />

              {/* Top Performing Content Spotlight */}
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between px-1">
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Top Performing Content
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {data.content.posts}p · {data.content.reels}r · {data.content.stories}s
                  </Text>
                </View>
                <SpotlightCard
                  label="Top Post"
                  item={data.topByType?.post ?? null}
                  icon={<FileText size={13} color="#a1a1aa" />}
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
                  item={data.topByType?.reel ?? null}
                  icon={<Film size={13} color="#a1a1aa" />}
                  onPress={() => setTab('reels')}
                />
                <SpotlightCard
                  label="Top Story"
                  item={data.topByType?.story ?? null}
                  icon={<Radio size={13} color="#a1a1aa" />}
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
                        className={`rounded-full px-3 py-1 ${
                          active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-semibold capitalize ${
                            active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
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
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-8 items-center">
              <Text className="text-xs text-zinc-500">No post analytics in this period.</Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(postsQuery.data ?? []).map((row) => (
                <Pressable
                  key={row.postId}
                  onPress={() => router.push(`/posts/${row.postId}` as never)}
                  className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-2"
                >
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100" numberOfLines={2}>
                    {row.preview || `Post #${row.postId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11px] text-zinc-500">{row.impressions} impr</Text>
                    <Text className="text-[11px] text-zinc-500">{row.reach} reach</Text>
                    <Text className="text-[11px] text-zinc-500">{row.likes} likes</Text>
                    <Text className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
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
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-8 items-center">
              <Text className="text-xs text-zinc-500">No reel analytics in this period.</Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(reelsQuery.data ?? []).map((row) => (
                <Pressable
                  key={row.reelId}
                  onPress={() => router.push(buildReelRoute(row.reelId) as never)}
                  className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-2"
                >
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100" numberOfLines={2}>
                    {row.preview || `Reel #${row.reelId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11px] text-zinc-500">{row.views} views</Text>
                    <Text className="text-[11px] text-zinc-500">
                      {row.avgWatchSeconds.toFixed(1)}s avg watch
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      {Math.round(row.completionRate * 100)}% comp
                    </Text>
                    <Text className="text-[11px] text-zinc-500">{row.likes} likes</Text>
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
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-8 items-center">
              <Text className="text-xs text-zinc-500">No story analytics in this period.</Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(storiesQuery.data ?? []).map((row) => (
                <View key={row.storyId} className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-2">
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100" numberOfLines={2}>
                    {row.preview || `${row.mediaType || 'Story'} #${row.storyId.slice(-6)}`}
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11px] text-zinc-500">{row.uniqueViewers} viewers</Text>
                    <Text className="text-[11px] text-zinc-500">
                      {Math.round(row.completionRate * 100)}% completed
                    </Text>
                    <Text className="text-[11px] text-zinc-500">{row.replies} replies</Text>
                    <Text className="text-[11px] text-zinc-500">{row.exits} exits</Text>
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
              <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Follower Acquisition Sources
                </Text>
                {(sourcesQuery.data?.sources ?? []).length === 0 ? (
                  <Text className="text-xs text-zinc-500">No follow attribution events yet.</Text>
                ) : (
                  (() => {
                    const sources = sourcesQuery.data?.sources ?? [];
                    const maxCount = Math.max(1, ...sources.map((s) => s.newFollowers));
                    return sources.map((src) => (
                      <View key={src.source} className="gap-1">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-xs font-medium capitalize text-zinc-800 dark:text-zinc-200">
                            {src.source.replace(/_/g, ' ')}
                          </Text>
                          <Text className="text-xs font-semibold text-zinc-500">
                            +{src.newFollowers}
                          </Text>
                        </View>
                        <View className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <View
                            style={{ width: `${Math.max(8, (src.newFollowers / maxCount) * 100)}%` }}
                            className="h-full rounded-full bg-blue-500"
                          />
                        </View>
                      </View>
                    ));
                  })()
                )}
              </View>

              <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Audience Activity by Day
                </Text>
                {(activityQuery.data?.byDayOfWeek ?? []).length === 0 ? (
                  <Text className="text-xs text-zinc-500">No weekly follower activity yet.</Text>
                ) : (
                  <DailyBarChart
                    title="Weekly Distribution"
                    data={(activityQuery.data?.byDayOfWeek ?? []).map((d) => ({
                      label: d.day.toUpperCase(),
                      value: d.activeFollowers,
                    }))}
                    primaryColor="#10b981"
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
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-8 items-center gap-1.5">
              <Hash size={22} color="#71717a" />
              <Text className="text-xs text-zinc-500">No hashtagged posts in this period.</Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {(hashtagsQuery.data?.hashtags ?? []).map((row) => (
                <Pressable
                  key={row.tag}
                  onPress={() => router.push(`/hashtag/${encodeURIComponent(row.tag)}` as never)}
                  className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 gap-1.5"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      #{row.tag}
                    </Text>
                    <View
                      className={`rounded-full px-2.5 py-0.5 ${
                        row.verdict === 'high'
                          ? 'bg-emerald-500/15'
                          : row.verdict === 'low'
                            ? 'bg-red-500/15'
                            : 'bg-zinc-200 dark:bg-zinc-800'
                      }`}
                    >
                      <Text
                        className={`text-[10px] font-semibold capitalize ${
                          row.verdict === 'high'
                            ? 'text-emerald-500'
                            : row.verdict === 'low'
                              ? 'text-red-500'
                              : 'text-zinc-500'
                        }`}
                      >
                        {row.verdict}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11px] text-zinc-500">{row.posts} posts</Text>
                    <Text className="text-[11px] text-zinc-500">{row.impressions} impr</Text>
                    <Text className="text-[11px] text-zinc-500">{row.reach} reach</Text>
                    <Text className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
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
