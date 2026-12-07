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
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { socialApi } from '@/lib/social-api';

export default function FollowedHashtagsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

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
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Followed Hashtags
          </Text>
          <Text className="text-xs text-zinc-500">
            Included in your Following tags feed
          </Text>
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.tag}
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
            <ActivityIndicator className="my-12" />
          ) : (
            <View className="py-20 items-center gap-2 px-6">
              <Hash size={28} color="#71717a" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No followed hashtags
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Follow hashtags from Explore or any post to see them here.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-3">
            <Pressable
              onPress={() => router.push(`/hashtag/${encodeURIComponent(item.tag)}` as never)}
              className="flex-row items-center gap-3 flex-1 min-w-0"
            >
              <View className="w-9 h-9 rounded-xl bg-blue-500/10 items-center justify-center">
                <Hash size={17} color="#3b82f6" />
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                  #{item.tag}
                </Text>
                <Text className="text-xs text-zinc-500">
                  {item.followerCount} {item.followerCount === 1 ? 'follower' : 'followers'}
                  {item.banned ? ' · Restricted' : ''}
                </Text>
              </View>
            </Pressable>

            <Button
              size="sm"
              variant="outline"
              title="Unfollow"
              disabled={unfollowMutation.isPending}
              onPress={() => unfollowMutation.mutate(item.tag)}
            />
          </View>
        )}
      />
    </Screen>
  );
}
