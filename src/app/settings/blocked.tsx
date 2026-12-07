import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserCheck } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';

export default function BlockedUsersSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const blockedQuery = useQuery({
    queryKey: ['blocked-users'],
    queryFn: () => profileApi.getBlockedUsers(),
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) => profileApi.unblockUser(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      showToast('User Unblocked', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Unblock failed', err.message || 'Could not unblock user.', 'error');
    },
  });

  const blocked = blockedQuery.data || [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Blocked Users
          </Text>
          <Text className="text-xs text-zinc-500">
            Blocked contacts cannot message or call you
          </Text>
        </View>
      </View>

      <FlatList
        data={blocked}
        keyExtractor={(item) => item.userId}
        refreshControl={
          <RefreshControl
            refreshing={blockedQuery.isRefetching}
            onRefresh={() => {
              void blockedQuery.refetch();
            }}
          />
        }
        ListEmptyComponent={
          blockedQuery.isLoading ? (
            <ActivityIndicator className="my-12" />
          ) : (
            <View className="py-20 items-center gap-2 px-6">
              <UserCheck size={30} color="#10b981" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                You haven&apos;t blocked anyone
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Contacts you block from conversations or profiles appear here.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-3">
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <Avatar uri={item.avatarUrl} name={item.name || item.username} size="sm" />
              <View className="flex-1 min-w-0">
                <Text
                  className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                  numberOfLines={1}
                >
                  {item.name || item.username}
                </Text>
                <Text className="text-xs text-zinc-500" numberOfLines={1}>
                  @{item.username}
                </Text>
              </View>
            </View>
            <Button
              size="sm"
              variant="outline"
              title="Unblock"
              disabled={unblockMutation.isPending}
              onPress={() => unblockMutation.mutate(item.userId)}
            />
          </View>
        )}
      />
    </Screen>
  );
}
