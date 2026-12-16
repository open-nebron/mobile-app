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
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { useAppTheme } from '@/lib/theme';

export default function BlockedUsersSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();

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
      <View className="flex-row items-center justify-between gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Blocked Users
          </Text>
        </View>
        <View className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
          <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {blocked.length} blocked
          </Text>
        </View>
      </View>

      <FlatList
        data={blocked}
        keyExtractor={(item) => item.userId}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
        ListHeaderComponent={
          <Text className="text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
            Blocked accounts cannot view your profile, mention you, or send you direct messages.
          </Text>
        }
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
            <ActivityIndicator className="my-12" color={palette.primary} />
          ) : (
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                <UserCheck size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                You haven&apos;t blocked any accounts
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Contacts you block from conversations or profiles appear here.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <Avatar uri={item.avatarUrl} name={item.name || item.username} size="sm" />
              <View className="flex-1 min-w-0">
                <Text
                  className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                  numberOfLines={1}
                >
                  {item.name || item.username}
                </Text>
                <Text
                  className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                  numberOfLines={1}
                >
                  @{item.username}
                </Text>
              </View>
            </View>
            <Pressable
              disabled={unblockMutation.isPending}
              onPress={() => unblockMutation.mutate(item.userId)}
              className="px-3.5 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
            >
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Unblock
              </Text>
            </Pressable>
          </View>
        )}
      />
    </Screen>
  );
}
