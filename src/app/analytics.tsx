import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, Eye, Heart, Lock, TrendingUp, Users } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { analyticsApi, isCreatorStudioEligible } from '@/lib/analytics-api';
import { useProfile } from '@/hooks/useProfile';
import type { AnalyticsPeriod } from '@/types';

const PERIODS: Array<{ key: AnalyticsPeriod; label: string }> = [
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: '90d', label: '90 Days' },
];

export default function AnalyticsOverviewScreen() {
  const router = useRouter();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const [period, setPeriod] = React.useState<AnalyticsPeriod>('30d');

  const eligible = isCreatorStudioEligible(profile);

  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview', period],
    queryFn: () => analyticsApi.getOverview(period, true),
    enabled: eligible,
  });

  if (profileLoading) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator />
      </Screen>
    );
  }

  if (!eligible) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Creator Studio
          </Text>
        </View>
        <View className="flex-1 items-center justify-center px-8">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-zinc-200 dark:bg-zinc-900 mb-3">
            {profile?.isPrivate ? <Lock size={24} color="#71717a" /> : <BarChart3 size={24} color="#71717a" />}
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

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Creator Studio
          </Text>
        </View>
        <Pressable onPress={() => router.push('/settings/creator-studio' as never)}>
          <Text className="text-xs font-semibold text-blue-500">Settings</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => {
              void overviewQuery.refetch();
            }}
          />
        }
      >
        <View className="flex-row gap-2 mb-4">
          {PERIODS.map((p) => {
            const active = period === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => setPeriod(p.key)}
                className={`flex-1 rounded-xl border py-2 items-center ${
                  active
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-white dark:text-zinc-900' : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {overviewQuery.isLoading ? (
          <ActivityIndicator className="my-12" />
        ) : overviewQuery.isError || !data ? (
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 items-center">
            <Text className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {(overviewQuery.error as Error)?.message || 'Could not load analytics.'}
            </Text>
          </View>
        ) : (
          <>
            {/* KPI Grid */}
            <View className="flex-row flex-wrap gap-3 mb-5">
              <View className="w-[48%] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                <View className="flex-row items-center gap-1.5 mb-1">
                  <Eye size={14} color="#3b82f6" />
                  <Text className="text-xs text-zinc-500">Impressions</Text>
                </View>
                <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {data.engagement.impressions}
                </Text>
                <Text className="text-[11px] text-zinc-500">Reach: {data.engagement.reach}</Text>
              </View>

              <View className="w-[48%] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                <View className="flex-row items-center gap-1.5 mb-1">
                  <Users size={14} color="#10b981" />
                  <Text className="text-xs text-zinc-500">Followers</Text>
                </View>
                <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {data.followers.total}
                </Text>
                <Text className="text-[11px] text-emerald-500">
                  {data.followers.gained >= 0 ? `+${data.followers.gained}` : data.followers.gained}{' '}
                  in {period}
                </Text>
              </View>

              <View className="w-[48%] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                <View className="flex-row items-center gap-1.5 mb-1">
                  <Heart size={14} color="#ec4899" />
                  <Text className="text-xs text-zinc-500">Engagement</Text>
                </View>
                <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {data.engagement.likes + data.engagement.comments + data.engagement.shares}
                </Text>
                <Text className="text-[11px] text-zinc-500">
                  {data.engagement.likes} likes · {data.engagement.saves} saves
                </Text>
              </View>

              <View className="w-[48%] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                <View className="flex-row items-center gap-1.5 mb-1">
                  <TrendingUp size={14} color="#f59e0b" />
                  <Text className="text-xs text-zinc-500">Profile Visits</Text>
                </View>
                <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {data.profileVisits}
                </Text>
                <Text className="text-[11px] text-zinc-500">
                  {data.content.posts} posts · {data.content.reels} reels
                </Text>
              </View>
            </View>

            {/* Top Content */}
            <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Top Content
            </Text>
            {data.topContent.length === 0 ? (
              <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
                <Text className="text-xs text-zinc-500 text-center">
                  No content activity recorded in this period yet.
                </Text>
              </View>
            ) : (
              data.topContent.slice(0, 5).map((item) => (
                <View
                  key={`${item.contentType}-${item.contentId}`}
                  className="mb-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5"
                >
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="text-[11px] font-bold uppercase text-blue-500">
                      {item.contentType}
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      {item.metrics.impressions} views
                    </Text>
                  </View>
                  <Text
                    className="text-sm text-zinc-900 dark:text-zinc-100"
                    numberOfLines={2}
                  >
                    {item.preview || 'Media post'}
                  </Text>
                  <Text className="mt-1.5 text-[11px] text-zinc-500">
                    {item.metrics.likes} likes · {item.metrics.comments} comments ·{' '}
                    {item.metrics.shares} shares
                  </Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
