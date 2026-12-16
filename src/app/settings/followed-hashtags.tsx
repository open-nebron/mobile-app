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
import { ArrowLeft, Hash } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';

export default function FollowedHashtagsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();

  const query = useQuery({
    queryKey: ['followed-hashtags'],
    queryFn: () => socialApi.listFollowedHashtags(100),
  });

  const unfollowMutation = useMutation({
    mutationFn: (tag: string) => socialApi.unfollowHashtag(tag),
    onSuccess: (_res, tag) => {
      showToast(`Unfollowed #${tag}`, undefined, 'success');
      void queryClient.invalidateQueries({ queryKey: ['followed-hashtags'] });
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (err: Error) => {
      showToast('Unfollow failed', err.message || 'Could not unfollow hashtag.', 'error');
    },
  });

  const items = query.data?.data || [];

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
            Followed Hashtags
          </Text>
        </View>
        <View className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
          <Text
            style={{ color: shared.storyUnviewed }}
            className="font-mono text-xs font-medium"
          >
            {items.length} active
          </Text>
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.tag}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
        ListHeaderComponent={
          <Text className="text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
            Posts tagged with these hashtags appear in your{' '}
            <Text className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              Following tags
            </Text>{' '}
            feed.
          </Text>
        }
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => {
              void query.refetch();
            }}
          />
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator className="my-12" color={palette.primary} />
          ) : (
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                <Hash size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                You are not following any hashtags yet
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Follow hashtags from Explore or any post to see them here.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3">
            <Pressable
              onPress={() => router.push(`/hashtag/${encodeURIComponent(item.tag)}` as never)}
              className="flex-row items-center gap-3 flex-1 min-w-0"
            >
              <View className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                <Hash size={18} color={shared.storyUnviewed} />
              </View>
              <View className="flex-1 min-w-0">
                <Text
                  className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                  numberOfLines={1}
                >
                  #{item.tag}
                </Text>
                <Text
                  className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                  numberOfLines={1}
                >
                  {item.followerCount} {item.followerCount === 1 ? 'follower' : 'followers'}
                  {item.banned ? ' · Restricted' : ''}
                </Text>
              </View>
            </Pressable>

            <Pressable
              disabled={unfollowMutation.isPending}
              onPress={() => unfollowMutation.mutate(item.tag)}
              className="px-3.5 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
            >
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Unfollow
              </Text>
            </Pressable>
          </View>
        )}
      />
    </Screen>
  );
}
