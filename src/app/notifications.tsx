import * as React from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, UserPlus, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { exploreApi } from '@/lib/explore-api';

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const requestsQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(30),
  });

  const requests = requestsQuery.data?.data || [];

  return (
    <Screen edges={['top', 'left', 'right']}>
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          Activity & Follow Requests
        </Text>
      </View>

      {requestsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#71717a" />
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          contentContainerClassName="p-4 gap-3"
          ListEmptyComponent={
            <View className="py-16 items-center gap-2">
              <UserPlus size={28} color="#71717a" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                You're all caught up
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                No pending follow requests or new activity.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex-row items-center justify-between gap-3">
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
                  <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                    {item.requester.name || item.requester.username}
                  </Text>
                  <Text className="text-xs text-zinc-500" numberOfLines={1}>
                    @{item.requester.username} wants to follow you
                  </Text>
                </View>
              </Pressable>

              <View className="flex-row items-center gap-2">
                <Button
                  size="sm"
                  onPress={async () => {
                    await exploreApi.approveFollowRequest(item.id);
                    queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                  }}
                >
                  <Check size={14} color="#71717a" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    await exploreApi.declineFollowRequest(item.id);
                    queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                  }}
                >
                  <X size={14} color="#71717a" />
                </Button>
              </View>
            </View>
          )}
        />
      )}
    </Screen>
  );
}
