import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUp, Bell, Bookmark, ImagePlus, Plus, Radio, Search, UserPlus } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { StoriesBar } from '@/components/feed/StoriesBar';
import { StoryComposerModal } from '@/components/feed/StoryComposerModal';
import { StoryViewerModal } from '@/components/feed/StoryViewerModal';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { CreatePostModal } from '@/components/feed/CreatePostModal';
import { useProfile } from '@/hooks/useProfile';
import { getWsClient } from '@/hooks/useWs';
import { analyticsApi } from '@/lib/analytics-api';
import { exploreApi } from '@/lib/explore-api';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { storiesApi } from '@/lib/stories-api';
import type { Post } from '@/types';

type FeedTab = 'for-you' | 'following' | 'following-tags';

const FEED_TABS: Array<{ key: FeedTab; label: string }> = [
  { key: 'for-you', label: 'For You' },
  { key: 'following', label: 'Following' },
  { key: 'following-tags', label: 'Following tags' },
];

export default function HomeTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const [feedTab, setFeedTab] = React.useState<FeedTab>('for-you');
  const [selectedStoryGroupIdx, setSelectedStoryGroupIdx] = React.useState<number | null>(null);
  const [storyComposerOpen, setStoryComposerOpen] = React.useState(false);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newPostCount, setNewPostCount] = React.useState(0);
  const [followedSuggestions, setFollowedSuggestions] = React.useState<Set<string>>(new Set());

  const listRef = React.useRef<FlatList<Post>>(null);
  const scrollYRef = React.useRef(0);
  const impressedIdsRef = React.useRef<Set<string>>(new Set());

  const storiesQuery = useQuery({
    queryKey: ['stories'],
    queryFn: () => storiesApi.getStories(),
  });

  const followingFeed = useInfiniteQuery({
    queryKey: ['feed', feedTab],
    queryFn: ({ pageParam }) =>
      socialApi.getFeed({
        limit: 20,
        before: pageParam as string | undefined,
        includeFollowedTags: feedTab === 'following-tags',
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.data.length > 0
        ? lastPage.data[lastPage.data.length - 1].createdAt
        : undefined,
    enabled: feedTab === 'following' || feedTab === 'following-tags',
  });

  const forYouFeed = useInfiniteQuery({
    queryKey: ['feed', 'for-you'],
    queryFn: ({ pageParam }) =>
      socialApi.getRecommendedFeed(pageParam as string | undefined, 20),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.cursor ? lastPage.cursor : undefined,
    enabled: feedTab === 'for-you',
  });

  const suggestionsQuery = useQuery({
    queryKey: ['explore', 'suggestions'],
    queryFn: () => exploreApi.getSuggestions(6),
    enabled: feedTab === 'following' || feedTab === 'for-you',
  });

  React.useEffect(() => {
    const ws = getWsClient();
    const offCreated = ws.on('core.post.created', () => {
      if (scrollYRef.current > 120) {
        setNewPostCount((c) => c + 1);
      }
    });
    return () => {
      offCreated();
    };
  }, []);

  const activeQuery = feedTab === 'for-you' ? forYouFeed : followingFeed;
  const posts = React.useMemo(
    () => (activeQuery.data?.pages || []).flatMap((p) => p.data || []),
    [activeQuery.data]
  );

  const patchPostInFeedCache = (postId: string, updater: (p: Post) => Post) => {
    queryClient.setQueriesData<{ pages?: Array<{ data?: Post[] }> }>(
      { queryKey: ['feed'] },
      (old) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: (page.data || []).map((p) => (p.id === postId ? updater(p) : p)),
          })),
        };
      }
    );
  };

  const handleToggleLike = async (post: Post) => {
    const nextLiked = !post.likedByViewer;
    patchPostInFeedCache(post.id, (p) => ({
      ...p,
      likedByViewer: nextLiked,
      likeCount: Math.max(0, (p.likeCount ?? 0) + (nextLiked ? 1 : -1)),
    }));
    try {
      if (post.contentType === 'reel') {
        if (post.likedByViewer) await reelsApi.unlikeReel(post.id);
        else await reelsApi.likeReel(post.id);
      } else {
        if (post.likedByViewer) await socialApi.unlikePost(post.id);
        else await socialApi.likePost(post.id);
      }
    } catch {
      patchPostInFeedCache(post.id, () => post);
    }
  };

  const handleToggleSave = async (post: Post) => {
    const nextSaved = !post.savedByViewer;
    patchPostInFeedCache(post.id, (p) => ({
      ...p,
      savedByViewer: nextSaved,
      saveCount: Math.max(0, (p.saveCount ?? 0) + (nextSaved ? 1 : -1)),
    }));
    try {
      if (post.contentType === 'reel') {
        if (post.savedByViewer) await reelsApi.unsaveReel(post.id);
        else await reelsApi.saveReel(post.id);
      } else {
        if (post.savedByViewer) await socialApi.unsavePost(post.id);
        else await socialApi.savePost(post.id);
      }
    } catch {
      patchPostInFeedCache(post.id, () => post);
    }
  };

  const handleAddStory = () => {
    setStoryComposerOpen(true);
  };

  const handleRefreshAndScrollTop = () => {
    setNewPostCount(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    void storiesQuery.refetch();
    void activeQuery.refetch();
  };

  const viewabilityConfig = React.useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onViewableItemsChanged = React.useRef(
    ({ viewableItems }: { viewableItems: Array<{ item: Post; isViewable?: boolean | null }> }) => {
      for (const entry of viewableItems) {
        const post = entry.item;
        if (!entry.isViewable || !post?.id) continue;
        if (impressedIdsRef.current.has(post.id)) continue;
        impressedIdsRef.current.add(post.id);
        void analyticsApi
          .recordImpression({
            contentType: post.contentType === 'reel' ? 'reel' : 'post',
            contentId: post.id,
            source: feedTab === 'for-you' ? 'recommendations' : 'feed',
          })
          .catch(() => undefined);
      }
    }
  ).current;

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5">
          <View className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
            <Text className="text-base font-extrabold text-white dark:text-zinc-950">N</Text>
          </View>
          <Text className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Nebron
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/search' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Search"
          >
            <Search size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/live' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Live streams"
          >
            <Radio size={17} color="#ef4444" />
          </Pressable>
          <Pressable
            onPress={() => setCreateOpen(true)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Create post"
          >
            <Plus size={18} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/saved' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Saved"
          >
            <Bookmark size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/notifications' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Notifications"
          >
            <Bell size={18} color="#71717a" />
          </Pressable>
          <Pressable onPress={() => router.push('/profile' as never)}>
            <Avatar uri={profile?.avatarUrl} name={profile?.name || profile?.username} size="sm" />
          </Pressable>
        </View>
      </View>

      {/* For You / Following / Following Tags Switcher */}
      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {FEED_TABS.map((tab) => {
          const active = feedTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                setFeedTab(tab.key);
                setNewPostCount(0);
              }}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                }`}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className="flex-1 relative">
        {newPostCount > 0 ? (
          <View className="absolute top-3 left-0 right-0 z-20 items-center pointer-events-box-none">
            <Pressable
              onPress={handleRefreshAndScrollTop}
              className="flex-row items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 shadow-lg"
            >
              <ArrowUp size={13} color="#3b82f6" />
              <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                {newPostCount} new {newPostCount === 1 ? 'post' : 'posts'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={posts}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          windowSize={5}
          maxToRenderPerBatch={4}
          initialNumToRender={4}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={100}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          ListHeaderComponent={
            <View>
              <StoriesBar
                groups={storiesQuery.data?.groups || []}
                myAvatarUrl={profile?.avatarUrl}
                myName={profile?.name || profile?.username}
                onSelectGroup={(group) => {
                  const list = storiesQuery.data?.groups || [];
                  const idx = list.findIndex((g) => g.userId === group.userId);
                  setSelectedStoryGroupIdx(idx >= 0 ? idx : 0);
                }}
                onAddStory={handleAddStory}
              />
              {/* Inline Quick Composer Card (matching Web Home) */}
              <Pressable
                onPress={() => setCreateOpen(true)}
                className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
              >
                <Avatar
                  uri={profile?.avatarUrl}
                  name={profile?.name || profile?.username}
                  size="sm"
                />
                <View className="flex-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 border border-zinc-200 dark:border-zinc-800">
                  <Text className="text-sm text-zinc-500">What&apos;s happening?</Text>
                </View>
                <View className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900">
                  <ImagePlus size={17} color="#71717a" />
                </View>
              </Pressable>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={activeQuery.isRefetching}
              onRefresh={handleRefreshAndScrollTop}
            />
          }
          onEndReached={() => {
            if (activeQuery.hasNextPage && !activeQuery.isFetchingNextPage) {
              void activeQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            activeQuery.isLoading ? (
              <View className="py-16 items-center">
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : (
              <View className="py-10 px-4 gap-4">
                <View className="items-center gap-1.5">
                  <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Your feed is quiet
                  </Text>
                  <Text className="text-xs text-zinc-500 text-center">
                    {feedTab === 'following-tags'
                      ? 'Posts matching your followed hashtags will appear here.'
                      : 'Follow creators or create your first post to get started.'}
                  </Text>
                </View>

                {(feedTab === 'following' || feedTab === 'for-you') &&
                (suggestionsQuery.data?.length || 0) > 0 ? (
                  <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-3">
                    <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Suggested for you
                    </Text>
                    {(suggestionsQuery.data || []).slice(0, 4).map((u) => {
                      const followed = followedSuggestions.has(u.userId);
                      return (
                        <View
                          key={u.userId}
                          className="flex-row items-center justify-between gap-3"
                        >
                          <Pressable
                            onPress={() => router.push(`/users/${u.userId}` as never)}
                            className="flex-row items-center gap-2.5 flex-1"
                          >
                            <Avatar uri={u.avatarUrl} name={u.name || u.username} size="sm" />
                            <View className="flex-1">
                              <Text
                                className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                                numberOfLines={1}
                              >
                                {u.name || u.username}
                              </Text>
                              <Text className="text-xs text-zinc-500" numberOfLines={1}>
                                @{u.username}
                              </Text>
                            </View>
                          </Pressable>
                          <Button
                            size="sm"
                            variant={followed ? 'secondary' : 'primary'}
                            title={followed ? 'Following' : 'Follow'}
                            disabled={followed}
                            onPress={async () => {
                              setFollowedSuggestions((prev) => new Set(prev).add(u.userId));
                              await socialApi.followUser(u.userId, 'suggestion').catch(() => undefined);
                            }}
                          >
                            {!followed ? <UserPlus size={13} color="#71717a" /> : null}
                          </Button>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            )
          }
          ListFooterComponent={
            activeQuery.isFetchingNextPage ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              isOwnPost={item.author?.userId === profile?.userId}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onOpenComments={setCommentsPost}
              onPressAuthor={(authorId) => router.push(`/users/${authorId}` as never)}
              onDeletePost={async (postId) => {
                await socialApi.deletePost(postId);
                queryClient.invalidateQueries({ queryKey: ['feed'] });
              }}
              onMuteAuthor={async (authorId) => {
                await socialApi.submitFeedFeedback({
                  targetType: 'author',
                  targetId: authorId,
                  reason: 'mute_author',
                });
                queryClient.invalidateQueries({ queryKey: ['feed'] });
              }}
            />
          )}
        />
      </View>

      <StoryViewerModal
        groups={storiesQuery.data?.groups || []}
        initialGroupIndex={selectedStoryGroupIdx}
        onClose={() => setSelectedStoryGroupIdx(null)}
      />

      <StoryComposerModal
        visible={storyComposerOpen}
        onClose={() => setStoryComposerOpen(false)}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ['stories'] });
        }}
      />

      <CommentsModal
        post={commentsPost}
        visible={Boolean(commentsPost)}
        onClose={() => setCommentsPost(null)}
      />

      <CreatePostModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['feed'] })}
      />
    </Screen>
  );
}
