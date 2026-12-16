import * as React from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, Bookmark, MessageSquare, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton, FeedSkeletonList } from '@/components/ui/Skeleton';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';
import type { Comment, Post } from '@/types';

type SavedTab = 'posts' | 'comments';

export default function SavedScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const { data: profile } = useProfile();
  const [tab, setTab] = React.useState<SavedTab>('posts');
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);

  const postsQuery = useQuery({
    queryKey: ['saved-posts'],
    queryFn: () => socialApi.getSavedPosts(40),
  });

  const commentsQuery = useQuery({
    queryKey: ['saved-comments'],
    queryFn: () => socialApi.getSavedComments(40),
    enabled: tab === 'comments',
  });

  const unsaveCommentMutation = useMutation({
    mutationFn: (commentId: string) => socialApi.unsaveComment(commentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['saved-comments'] });
      showToast('Removed from saved', undefined, 'success');
    },
  });

  const savedPosts = postsQuery.data || [];
  const savedComments = commentsQuery.data || [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Saved
        </Text>
      </View>

      <View className="px-4 pb-3 pt-1">
        <View className="flex-row rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low p-1">
          {([
            { key: 'posts', label: 'Posts' },
            { key: 'comments', label: 'Comments' },
          ] as const).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                className={`flex-1 py-2 rounded-full items-center ${
                  active
                    ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                    : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {tab === 'posts' ? (
        <FlatList
          data={savedPosts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={postsQuery.isRefetching}
              onRefresh={() => {
                void postsQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            postsQuery.isLoading ? (
              <FeedSkeletonList count={2} />
            ) : (
              <View className="mx-4 mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <Bookmark size={20} color={shared.storyUnviewed} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No saved posts
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  Tap the bookmark icon on any post to save it here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <PostCard
              post={{ ...item, savedByViewer: true }}
              isOwnPost={item.author?.userId === profile?.userId}
              onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
              onOpenComments={setCommentsPost}
              onToggleLike={async (p) => {
                if (p.likedByViewer) await socialApi.unlikePost(p.id);
                else await socialApi.likePost(p.id);
                void postsQuery.refetch();
              }}
              onToggleSave={async (p) => {
                await socialApi.unsavePost(p.id);
                void postsQuery.refetch();
              }}
            />
          )}
        />
      ) : (
        <FlatList
          data={savedComments}
          keyExtractor={(c: Comment) => c.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={commentsQuery.isRefetching}
              onRefresh={() => {
                void commentsQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            commentsQuery.isLoading ? (
              <CardListSkeleton count={4} />
            ) : (
              <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <MessageSquare size={20} color={palette.onSurfaceVariant} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No saved comments
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  Bookmark helpful comments to revisit them anytime.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                if (item.postId) router.push(`/posts/${item.postId}` as never);
              }}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-start justify-between gap-3 active:opacity-85"
            >
              <View className="flex-row items-start gap-3 flex-1 min-w-0">
                <Avatar
                  uri={item.author?.avatarUrl}
                  name={item.author?.name || item.author?.username}
                  size="sm"
                />
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-1.5 flex-wrap">
                    <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {item.author?.name || item.author?.username}
                    </Text>
                    {item.createdAt ? (
                      <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        · {formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })}
                      </Text>
                    ) : null}
                  </View>
                  <Text className="text-sm leading-5 text-light-on-surface dark:text-dark-on-surface mt-1">
                    {item.body}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => unsaveCommentMutation.mutate(item.id)}
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
              >
                <Trash2 size={14} color={palette.error} />
              </Pressable>
            </Pressable>
          )}
        />
      )}

      <CommentsModal
        post={commentsPost}
        visible={Boolean(commentsPost)}
        onClose={() => setCommentsPost(null)}
      />
    </Screen>
  );
}
