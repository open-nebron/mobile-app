import * as React from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Hash } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';
import type { Post } from '@/types';

const TABS = ['top', 'recent', 'media'] as const;
type HashtagTab = (typeof TABS)[number];

export default function HashtagScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette, shared } = useAppTheme();
  const { data: profile } = useProfile();

  const [tab, setTab] = React.useState<HashtagTab>('top');
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);

  const decodedTag = React.useMemo(() => decodeURIComponent(tag || '').replace(/^#/, ''), [tag]);

  const summaryQuery = useQuery({
    queryKey: ['hashtag-summary', decodedTag],
    queryFn: () => socialApi.getHashtagSummary(decodedTag),
    enabled: Boolean(decodedTag),
  });

  const query = useQuery({
    queryKey: ['hashtag-posts', decodedTag, tab],
    queryFn: () => socialApi.getHashtagPosts(decodedTag, { limit: 30, tab }),
    enabled: Boolean(decodedTag),
  });

  const followTagMutation = useMutation({
    mutationFn: async (currentlyFollowed: boolean) => {
      if (currentlyFollowed) await socialApi.unfollowHashtag(decodedTag);
      else await socialApi.followHashtag(decodedTag);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hashtag-summary', decodedTag] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  const followed = Boolean(summaryQuery.data?.followedByViewer);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text
            className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface shrink"
            numberOfLines={1}
          >
            #{decodedTag}
          </Text>
        </View>
        <Pressable
          disabled={followTagMutation.isPending}
          onPress={() => followTagMutation.mutate(followed)}
          style={followed ? { backgroundColor: shared.storyUnviewed } : undefined}
          className={`px-4 py-1.5 rounded-full active:opacity-85 ${
            followed
              ? ''
              : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              followed
                ? 'text-dark-on-primary'
                : 'text-light-on-surface dark:text-dark-on-surface'
            }`}
          >
            {followed ? 'Following' : 'Follow'}
          </Text>
        </Pressable>
      </View>

      {/* Tag Stats */}
      <View className="mx-4 mt-1 mb-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between">
        <View>
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
            {typeof query.data?.postCount === 'number' ? `${query.data.postCount} posts` : `#${decodedTag}`}
          </Text>
          {typeof summaryQuery.data?.followerCount === 'number' ? (
            <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {summaryQuery.data.followerCount} followers
            </Text>
          ) : null}
        </View>
        <Hash size={22} color={shared.storyUnviewed} />
      </View>

      {/* Top | Recent | Media Tabs */}
      <View className="mx-4 mb-2 flex-row rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low p-1">
        {TABS.map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              className={`flex-1 py-1.5 rounded-full items-center ${
                active
                  ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                  : ''
              }`}
            >
              <Text
                className={`text-xs font-semibold capitalize ${
                  active
                    ? 'text-light-on-surface dark:text-dark-on-surface'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {query.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : (
        <FlatList
          data={query.data?.data || []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => {
                void query.refetch();
              }}
            />
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              isOwnPost={item.author?.userId === profile?.userId}
              onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
              onToggleLike={async (p) => {
                if (p.likedByViewer) await socialApi.unlikePost(p.id);
                else await socialApi.likePost(p.id);
              }}
              onToggleSave={async (p) => {
                if (p.savedByViewer) await socialApi.unsavePost(p.id);
                else await socialApi.savePost(p.id);
              }}
              onOpenComments={setCommentsPost}
              onDeletePost={async (postId) => {
                await socialApi.deletePost(postId);
                queryClient.invalidateQueries({ queryKey: ['hashtag-posts', decodedTag] });
              }}
            />
          )}
          ListEmptyComponent={
            <View className="mx-4 mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center">
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                No posts found for #{decodedTag}.
              </Text>
            </View>
          }
        />
      )}

      <CommentsModal
        visible={Boolean(commentsPost)}
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
      />
    </Screen>
  );
}
