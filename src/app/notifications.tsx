import * as React from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, UserPlus, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { exploreApi } from '@/lib/explore-api';
import { useAppTheme } from '@/lib/theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette, shared } = useAppTheme();

  const requestsQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(30),
  });

  const requests = requestsQuery.data?.data || [];

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center gap-3">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Activity
        </Text>
      </View>

      {requestsQuery.isLoading ? (
        <View className="px-4 pt-2">
          <CardListSkeleton count={5} />
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={requestsQuery.isRefetching}
              onRefresh={() => {
                void requestsQuery.refetch();
              }}
            />
          }
          ListHeaderComponent={
            requests.length > 0 ? (
              <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-0.5">
                Incoming Follow Requests
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                <UserPlus size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                You&apos;re all caught up
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                No pending follow requests or new activity.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3">
              <Pressable
                onPress={() => router.push(`/users/${item.requester.userId}` as never)}
                className="flex-row items-center gap-3 flex-1 min-w-0"
              >
                <Avatar
                  uri={item.requester.avatarUrl}
                  name={item.requester.name || item.requester.username}
                  size="md"
                />
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={1}
                  >
                    {item.requester.name || item.requester.username}
                  </Text>
                  <Text
                    className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                    numberOfLines={1}
                  >
                    @{item.requester.username} · Wants to follow you
                  </Text>
                </View>
              </Pressable>

              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={async () => {
                    await exploreApi.approveFollowRequest(item.id);
                    void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                  }}
                  style={{ backgroundColor: shared.storyUnviewed }}
                  className="w-9 h-9 rounded-full items-center justify-center active:opacity-85"
                >
                  <Check size={16} color={palette.onPrimary} />
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await exploreApi.declineFollowRequest(item.id);
                    void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                  }}
                  className="w-9 h-9 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
                >
                  <X size={16} color={palette.onSurfaceVariant} />
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </Screen>
  );
}
