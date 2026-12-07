import * as React from 'react';
import {
  ActivityIndicator,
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
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import type { Comment, Post } from '@/types';

type SavedTab = 'posts' | 'comments';

export default function SavedScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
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
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Saved</Text>
          <Text className="text-xs text-zinc-500">Your bookmarked posts and comments</Text>
        </View>
      </View>

      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {([
          { key: 'posts', label: 'Posts' },
          { key: 'comments', label: 'Comments' },
        ] as const).map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                }`}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'posts' ? (
        <FlatList
          data={savedPosts}
          keyExtractor={(item) => item.id}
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
              <View className="py-16 items-center">
                <ActivityIndicator />
              </View>
            ) : (
              <View className="py-20 px-6 items-center gap-2">
                <Bookmark size={28} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No saved posts
                </Text>
                <Text className="text-xs text-zinc-500 text-center">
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
              <View className="py-16 items-center">
                <ActivityIndicator />
              </View>
            ) : (
              <View className="py-20 px-6 items-center gap-2">
                <MessageSquare size={28} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No saved comments
                </Text>
                <Text className="text-xs text-zinc-500 text-center">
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
              className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2.5 flex-1">
                  <Avatar
                    uri={item.author?.avatarUrl}
                    name={item.author?.name || item.author?.username}
                    size="xs"
                  />
                  <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {item.author?.name || item.author?.username}
                  </Text>
                  <Text className="text-[11px] text-zinc-500">
                    {item.createdAt
                      ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
                      : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => unsaveCommentMutation.mutate(item.id)}
                  className="p-1.5"
                >
                  <Trash2 size={15} color="#71717a" />
                </Pressable>
              </View>
              <Text className="text-sm text-zinc-800 dark:text-zinc-200">{item.body}</Text>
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
