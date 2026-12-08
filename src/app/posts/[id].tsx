import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Film, Send, Sparkles, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { PostCard } from '@/components/feed/PostCard';
import { CommentThreadItem } from '@/components/feed/CommentThreadItem';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import { buildReelRoute } from '@/lib/reels-utils';
import { detectTrailingSocialToken, replaceTrailingSocialToken } from '@/lib/social-tokens';
import type { Comment, Post } from '@/types';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const [commentText, setCommentText] = React.useState('');
  const [sort, setSort] = React.useState<'top' | 'new'>('new');
  const [replyTo, setReplyTo] = React.useState<Comment | null>(null);

  const postQuery = useQuery({
    queryKey: ['post', id],
    queryFn: () => socialApi.getPost(id!),
    enabled: Boolean(id),
  });

  const commentsQuery = useQuery({
    queryKey: ['post-comments', id, 'post', sort],
    queryFn: () => socialApi.getComments(id!, { limit: 50, sort }),
    enabled: Boolean(id),
  });

  const similarQuery = useQuery({
    queryKey: ['similar-content', 'post', id],
    queryFn: () => socialApi.getSimilarContent('post', id!, 6),
    enabled: Boolean(id),
  });

  const activeToken = React.useMemo(() => detectTrailingSocialToken(commentText), [commentText]);
  const mentionQuery = useQuery({
    queryKey: ['post-detail-mentions', activeToken?.query || ''],
    queryFn: () => socialApi.searchUsers(activeToken!.query, 6),
    enabled: Boolean(activeToken?.trigger === '@' && activeToken.query.length >= 1),
  });

  const addComment = useMutation({
    mutationFn: () =>
      socialApi.createComment(id!, commentText.trim(), replyTo?.id ?? null),
    onSuccess: () => {
      setCommentText('');
      setReplyTo(null);
      void queryClient.invalidateQueries({ queryKey: ['post-comments', id] });
      void queryClient.invalidateQueries({ queryKey: ['post', id] });
    },
  });

  const handleToggleLike = async (post: Post) => {
    try {
      if (post.likedByViewer) await socialApi.unlikePost(post.id);
      else await socialApi.likePost(post.id);
      void queryClient.invalidateQueries({ queryKey: ['post', id] });
    } catch {
      // Optimistic in PostCard
    }
  };

  const handleToggleSave = async (post: Post) => {
    try {
      if (post.savedByViewer) await socialApi.unsavePost(post.id);
      else await socialApi.savePost(post.id);
      void queryClient.invalidateQueries({ queryKey: ['post', id] });
    } catch {
      // Optimistic in PostCard
    }
  };

  const post = postQuery.data;
  const similarItems = similarQuery.data?.data || [];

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
            contentContainerClassName="pb-6"
            ListHeaderComponent={
              <View>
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
                    void queryClient.invalidateQueries({ queryKey: ['feed'] });
                    router.back();
                  }}
                />

                <View className="flex-row items-center justify-between px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
                  <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Comments ({post.commentCount})
                  </Text>
                  <View className="flex-row rounded-full bg-white dark:bg-zinc-900 p-0.5 border border-zinc-200 dark:border-zinc-800">
                    {(['new', 'top'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        onPress={() => setSort(mode)}
                        className={`px-2.5 py-0.5 rounded-full ${
                          sort === mode ? 'bg-zinc-900 dark:bg-zinc-100' : ''
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-semibold capitalize ${
                            sort === mode
                              ? 'text-white dark:text-zinc-950'
                              : 'text-zinc-500'
                          }`}
                        >
                          {mode}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
            }
            renderItem={({ item }) => (
              <View className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-900">
                <CommentThreadItem
                  comment={item}
                  targetId={post.id}
                  targetType="post"
                  postAuthorId={post.author?.userId}
                  onReply={(c) => setReplyTo(c)}
                  onChanged={() => {
                    void commentsQuery.refetch();
                    void postQuery.refetch();
                  }}
                />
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
            ListFooterComponent={
              similarItems.length > 0 ? (
                <View className="mt-4 px-4 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 gap-3">
                  <View className="flex-row items-center gap-1.5">
                    <Sparkles size={15} color="#3b82f6" />
                    <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      More like this
                    </Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="gap-3"
                  >
                    {similarItems.map((item) => {
                      const c = item.content;
                      const thumb = c.thumbnailUrl || c.imageUrl;
                      return (
                        <Pressable
                          key={`${item.contentType}-${c.id}`}
                          onPress={() => {
                            if (item.contentType === 'reel') {
                              router.push(buildReelRoute(c.id) as never);
                            } else {
                              router.push(`/posts/${c.id}` as never);
                            }
                          }}
                          className="w-52 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 justify-between gap-2.5"
                        >
                          <View className="gap-2">
                            {thumb ? (
                              <Image
                                source={{ uri: thumb }}
                                className="w-full h-24 rounded-xl"
                                resizeMode="cover"
                              />
                            ) : item.contentType === 'reel' ? (
                              <View className="w-full h-24 rounded-xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center">
                                <Film size={20} color="#71717a" />
                              </View>
                            ) : null}
                            <Text
                              className="text-xs font-medium text-zinc-800 dark:text-zinc-200"
                              numberOfLines={2}
                            >
                              {c.body || c.caption || 'View content'}
                            </Text>
                          </View>
                          <View className="flex-row items-center gap-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-900">
                            <Avatar
                              uri={c.author?.avatarUrl}
                              name={c.author?.name || c.author?.username}
                              size="xs"
                            />
                            <Text className="text-[11px] text-zinc-500 flex-1" numberOfLines={1}>
                              {c.author?.name || c.author?.username}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : undefined
            }
          />
        )}

        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2.5 gap-2">
          {replyTo ? (
            <View className="flex-row items-center justify-between px-2">
              <Text className="text-xs text-zinc-500">
                Replying to @{replyTo.author?.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <X size={14} color="#71717a" />
              </Pressable>
            </View>
          ) : null}

          {activeToken?.trigger === '@' && (mentionQuery.data || []).length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2"
            >
              {(mentionQuery.data || []).map((u) => (
                <Pressable
                  key={u.userId}
                  onPress={() => setCommentText((prev) => replaceTrailingSocialToken(prev, u.username))}
                  className="flex-row items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1"
                >
                  <Avatar uri={u.avatarUrl} name={u.name || u.username} size="xs" />
                  <Text className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    @{u.username}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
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
