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
import type { Post } from '@/types';

const TABS = ['top', 'recent', 'media'] as const;
type HashtagTab = (typeof TABS)[number];

export default function HashtagScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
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
    <Screen edges={['top']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View className="flex-row items-center gap-1.5 flex-1">
          <Hash size={18} color="#3b82f6" />
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              #{decodedTag}
            </Text>
            {typeof query.data?.postCount === 'number' ? (
              <Text className="text-[11px] text-zinc-500">
                {query.data.postCount} posts
                {typeof summaryQuery.data?.followerCount === 'number'
                  ? ` · ${summaryQuery.data.followerCount} followers`
                  : ''}
              </Text>
            ) : null}
          </View>
        </View>
        <Button
          size="sm"
          variant={followed ? 'secondary' : 'primary'}
          title={followed ? 'Following' : 'Follow'}
          disabled={followTagMutation.isPending}
          onPress={() => followTagMutation.mutate(followed)}
        />
      </View>

      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {TABS.map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold uppercase tracking-wide ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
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
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={query.data?.data || []}
          keyExtractor={(item) => item.id}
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
            <Text className="py-16 text-center text-xs text-zinc-500">
              No posts found for #{decodedTag}.
            </Text>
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
