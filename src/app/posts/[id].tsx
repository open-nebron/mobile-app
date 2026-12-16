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
import { useAppTheme } from '@/lib/theme';
import type { Comment, Post } from '@/types';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette, shared } = useAppTheme();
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
      <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Post
        </Text>
      </View>

      <KeyboardShiftView mode="screen">
        {postQuery.isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={palette.primary} />
          </View>
        ) : !post ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Post unavailable or deleted.
            </Text>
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

                <View className="flex-row items-center justify-between px-4 py-3">
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Comments ({post.commentCount})
                  </Text>
                  <View className="flex-row rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low p-0.5">
                    {(['top', 'new'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        onPress={() => setSort(mode)}
                        className={`px-2.5 py-0.5 rounded-full ${
                          sort === mode
                            ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                            : ''
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-semibold capitalize ${
                            sort === mode
                              ? 'text-light-on-surface dark:text-dark-on-surface'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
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
              <View className="mx-4 mb-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5">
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
                <ActivityIndicator className="my-8" color={palette.primary} />
              ) : (
                <Text className="py-10 text-center text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No comments yet. Be the first to reply.
                </Text>
              )
            }
            ListFooterComponent={
              similarItems.length > 0 ? (
                <View className="mt-4 px-4 py-4 gap-3">
                  <View className="flex-row items-center gap-1.5">
                    <Sparkles size={15} color={shared.storyUnviewed} />
                    <Text className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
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
                          className="w-52 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 justify-between gap-2.5 active:opacity-80"
                        >
                          <View className="gap-2">
                            {thumb ? (
                              <Image
                                source={{ uri: thumb }}
                                className="w-full h-24 rounded-md"
                                resizeMode="cover"
                              />
                            ) : item.contentType === 'reel' ? (
                              <View className="w-full h-24 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                                <Film size={20} color={palette.onSurfaceVariant} />
                              </View>
                            ) : null}
                            <Text
                              className="text-xs font-medium text-light-on-surface dark:text-dark-on-surface"
                              numberOfLines={2}
                            >
                              {c.body || c.caption || 'View content'}
                            </Text>
                          </View>
                          <View className="flex-row items-center gap-1.5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                            <Avatar
                              uri={c.author?.avatarUrl}
                              name={c.author?.name || c.author?.username}
                              size="xs"
                            />
                            <Text
                              className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                              numberOfLines={1}
                            >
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

        <View className="border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 bg-light-background dark:bg-dark-background px-3 py-2.5 gap-2">
          {replyTo ? (
            <View className="flex-row items-center justify-between px-2">
              <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Replying to @{replyTo.author?.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <X size={14} color={palette.onSurfaceVariant} />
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
                  className="flex-row items-center gap-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-2.5 py-1"
                >
                  <Avatar uri={u.avatarUrl} name={u.name || u.username} size="xs" />
                  <Text className="text-xs font-medium text-light-on-surface dark:text-dark-on-surface">
                    @{u.username}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <View className="flex-row items-center gap-2">
            <Avatar
              uri={profile?.avatarUrl}
              name={profile?.name || profile?.username || 'You'}
              size="xs"
            />
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              placeholder="Add a comment or @mention..."
              placeholderTextColor={palette.onSurfaceVariant}
              className="flex-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-4 py-2 text-sm text-light-on-surface dark:text-dark-on-surface"
            />
            <Pressable
              disabled={!commentText.trim() || addComment.isPending}
              onPress={() => addComment.mutate()}
              style={commentText.trim() ? { backgroundColor: shared.storyUnviewed } : undefined}
              className={`h-9 w-9 rounded-full items-center justify-center ${
                commentText.trim()
                  ? ''
                  : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
              }`}
            >
              <Send
                size={15}
                color={commentText.trim() ? palette.onPrimary : palette.onSurfaceVariant}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardShiftView>
    </Screen>
  );
}
