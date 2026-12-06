import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, Heart, Send } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { PostCard } from '@/components/feed/PostCard';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import type { Comment, Post } from '@/types';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const [commentText, setCommentText] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<Comment | null>(null);

  const postQuery = useQuery({
    queryKey: ['post', id],
    queryFn: () => socialApi.getPost(id!),
    enabled: Boolean(id),
  });

  const commentsQuery = useQuery({
    queryKey: ['post-comments', id, 'post'],
    queryFn: () => socialApi.getComments(id!, { limit: 50, sort: 'new' }),
    enabled: Boolean(id),
  });

  const addComment = useMutation({
    mutationFn: () =>
      socialApi.createComment(id!, commentText.trim(), replyTo?.id ?? null),
    onSuccess: () => {
      setCommentText('');
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['post-comments', id, 'post'] });
      queryClient.invalidateQueries({ queryKey: ['post', id] });
    },
  });

  const handleToggleLike = async (post: Post) => {
    try {
      if (post.likedByViewer) await socialApi.unlikePost(post.id);
      else await socialApi.likePost(post.id);
      queryClient.invalidateQueries({ queryKey: ['post', id] });
    } catch {
      // Optimistic in PostCard
    }
  };

  const handleToggleSave = async (post: Post) => {
    try {
      if (post.savedByViewer) await socialApi.unsavePost(post.id);
      else await socialApi.savePost(post.id);
      queryClient.invalidateQueries({ queryKey: ['post', id] });
    } catch {
      // Optimistic in PostCard
    }
  };

  const toggleCommentLike = async (c: Comment) => {
    const key = ['post-comments', id, 'post'];
    const nextLiked = !c.likedByViewer;
    queryClient.setQueryData<Comment[]>(key, (prev = []) =>
      prev.map((item) =>
        item.id === c.id
          ? {
              ...item,
              likedByViewer: nextLiked,
              likeCount: Math.max(0, (item.likeCount ?? 0) + (nextLiked ? 1 : -1)),
            }
          : item
      )
    );
    try {
      if (c.likedByViewer) await socialApi.unlikeComment(c.id);
      else await socialApi.likeComment(c.id);
    } catch {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const post = postQuery.data;

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Post</Text>
      </View>

      <KeyboardShiftView mode="screen">
        {postQuery.isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator />
          </View>
        ) : !post ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-sm text-zinc-500">Post unavailable or deleted.</Text>
          </View>
        ) : (
          <FlatList
            data={commentsQuery.data || []}
            keyExtractor={(c) => c.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ListHeaderComponent={
              <PostCard
                post={post}
                disableDetailNav
                isOwnPost={post.author?.userId === profile?.userId}
                onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
                onToggleLike={handleToggleLike}
                onToggleSave={handleToggleSave}
                onOpenComments={() => undefined}
                onDeletePost={async (postId) => {
                  await socialApi.deletePost(postId);
                  queryClient.invalidateQueries({ queryKey: ['feed'] });
                  router.back();
                }}
              />
            }
            renderItem={({ item }) => (
              <View className="flex-row gap-3 px-4 py-3 border-b border-zinc-100 dark:border-zinc-900">
                <Pressable onPress={() => router.push(`/users/${item.author.userId}` as never)}>
                  <Avatar
                    uri={item.author?.avatarUrl}
                    name={item.author?.name || item.author?.username}
                    size="sm"
                  />
                </Pressable>
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.author?.name || item.author?.username}
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      {item.createdAt
                        ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
                        : ''}
                    </Text>
                  </View>
                  <Text className="text-sm text-zinc-800 dark:text-zinc-200">{item.body}</Text>
                  <View className="flex-row items-center gap-4 pt-1">
                    <Pressable
                      onPress={() => {
                        void toggleCommentLike(item);
                      }}
                      className="flex-row items-center gap-1"
                    >
                      <Heart
                        size={13}
                        color={item.likedByViewer ? '#ef4444' : '#71717a'}
                        fill={item.likedByViewer ? '#ef4444' : 'transparent'}
                      />
                      <Text className="text-[11px] text-zinc-500">{item.likeCount ?? 0}</Text>
                    </Pressable>
                    <Pressable onPress={() => setReplyTo(item)}>
                      <Text className="text-[11px] font-medium text-zinc-500">Reply</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
            ListEmptyComponent={
              commentsQuery.isLoading ? (
                <ActivityIndicator className="my-8" />
              ) : (
                <Text className="py-10 text-center text-xs text-zinc-500">
                  No comments yet. Be the first to reply.
                </Text>
              )
            }
          />
        )}

        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2.5">
          {replyTo ? (
            <View className="flex-row items-center justify-between mb-1.5 px-2">
              <Text className="text-xs text-zinc-500">
                Replying to @{replyTo.author?.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <Text className="text-xs font-semibold text-zinc-500">Cancel</Text>
              </Pressable>
            </View>
          ) : null}
          <View className="flex-row items-center gap-2">
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              placeholder="Write a comment..."
              placeholderTextColor="#71717a"
              className="flex-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-4 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <Pressable
              disabled={!commentText.trim() || addComment.isPending}
              onPress={() => addComment.mutate()}
              className={`h-9 w-9 rounded-full items-center justify-center ${
                commentText.trim()
                  ? 'bg-zinc-900 dark:bg-zinc-100'
                  : 'bg-zinc-200 dark:bg-zinc-800'
              }`}
            >
              <Send size={15} color="#3b82f6" />
            </Pressable>
          </View>
        </View>
      </KeyboardShiftView>
    </Screen>
  );
}
