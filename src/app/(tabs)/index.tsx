import { ListeningNow } from '@/components/ListeningNow';
import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowUp, BadgeCheck, Bell, ImagePlus, Menu, Search } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { FeedSkeletonList } from '@/components/ui/Skeleton';
import { StoriesBar } from '@/components/feed/StoriesBar';
import { AppMenuModal } from '@/components/layout/AppMenuModal';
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
import { useAppTheme } from '@/lib/theme';
import type { Post } from '@/types';

type FeedTab = 'for-you' | 'following' | 'following-tags';

const FEED_TABS: Array<{ key: FeedTab; label: string; flexClass: string }> = [
  { key: 'for-you', label: 'For You', flexClass: 'flex-1' },
  { key: 'following', label: 'Following', flexClass: 'flex-1' },
  { key: 'following-tags', label: 'Following tags', flexClass: 'flex-[1.35]' },
];

export default function HomeTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const { palette, shared } = useAppTheme();

  const [feedTab, setFeedTab] = React.useState<FeedTab>('for-you');
  const [selectedStoryGroupIdx, setSelectedStoryGroupIdx] = React.useState<number | null>(null);
  const [storyComposerOpen, setStoryComposerOpen] = React.useState(false);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [newPostCount, setNewPostCount] = React.useState(0);
  const [followedSuggestions, setFollowedSuggestions] = React.useState<Set<string>>(new Set());

  const listRef = React.useRef<FlatList<Post>>(null);
  const scrollYRef = React.useRef(0);
  const impressedIdsRef = React.useRef<Set<string>>(new Set());

  const storiesQuery = useQuery({
    queryKey: ['stories'],
    queryFn: () => storiesApi.getStories(),
  });

  const requestsQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(10),
    staleTime: 30_000,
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

  const hasUnreadNotifications = (requestsQuery.data?.data?.length ?? 0) > 0;
  const suggestions = suggestionsQuery.data || [];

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

  const handleToggleFollowSuggestion = async (userId: string) => {
    const currentlyFollowed = followedSuggestions.has(userId);
    setFollowedSuggestions((prev) => {
      const next = new Set(prev);
      if (currentlyFollowed) next.delete(userId);
      else next.add(userId);
      return next;
    });
    try {
      if (currentlyFollowed) {
        await socialApi.unfollowUser(userId);
      } else {
        await socialApi.followUser(userId, 'suggestion');
      }
    } catch {
      setFollowedSuggestions((prev) => {
        const next = new Set(prev);
        if (currentlyFollowed) next.add(userId);
        else next.delete(userId);
        return next;
      });
    }
  };

  const renderSuggestionsCarousel = () => {
    if ((feedTab !== 'following' && feedTab !== 'for-you') || suggestions.length === 0) {
      return null;
    }

    return (
      <View className="gap-2.5 pt-1 pb-2">
        <Text className="px-4 text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
          Suggested for you
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="px-4 gap-3"
        >
          {suggestions.slice(0, 6).map((u) => {
            const followed = followedSuggestions.has(u.userId);
            return (
              <View
                key={u.userId}
                className="w-40 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/40 p-3 items-center gap-2 shadow-sm"
              >
                <Pressable
                  onPress={() => router.push(`/users/${u.userId}` as never)}
                  className="items-center gap-2 w-full"
                >
                  <Avatar uri={u.avatarUrl} name={u.name || u.username} size="lg" />
                  <View className="items-center w-full">
                    <View className="flex-row items-center justify-center gap-1 w-full">
                      <Text
                        className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                        numberOfLines={1}
                      >
                        {u.name || u.username}
                      </Text>
                      {u.verified ? <BadgeCheck size={13} color={shared.infoBlue} /> : null}
                    </View>
                    <Text
                      className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      numberOfLines={1}
                    >
                      @{u.username}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => void handleToggleFollowSuggestion(u.userId)}
                  className={`w-full py-1.5 rounded-full items-center ${
                    followed
                      ? 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant'
                      : 'bg-light-primary dark:bg-dark-primary'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      followed
                        ? 'text-light-on-surface dark:text-dark-on-surface'
                        : 'text-white dark:text-dark-on-primary'
                    }`}
                  >
                    {followed ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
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
      {/* 1. Top Header Bar + Segmented Pill Feed Switcher */}
      <View
        style={{ backgroundColor: palette.headerGlassBg }}
        className="px-4 pt-3 pb-3 gap-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2.5">
            <Pressable
              onPress={() => setMenuOpen(true)}
              className="w-9 h-9 rounded-full bg-light-surface-container/80 dark:bg-dark-surface-container/80 items-center justify-center active:opacity-75"
              accessibilityLabel="Open menu"
            >
              <Menu size={19} color={palette.onSurface} />
            </Pressable>
            <Text className="text-xl font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Nebron
            </Text>
          </View>

          <View className="flex-row items-center gap-1 rounded-full bg-light-surface-container/80 dark:bg-dark-surface-container/80 p-1">
            <Pressable
              onPress={() => router.push('/search' as never)}
              className="w-8 h-8 rounded-full items-center justify-center active:opacity-70"
              accessibilityLabel="Search"
            >
              <Search size={18} color={palette.onSurfaceVariant} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/notifications' as never)}
              className="relative w-8 h-8 rounded-full items-center justify-center active:opacity-70"
              accessibilityLabel="Notifications"
            >
              <Bell size={18} color={palette.onSurfaceVariant} />
              {hasUnreadNotifications ? (
                <View className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-light-secondary dark:bg-dark-secondary" />
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => router.push('/profile' as never)}
              className="w-8 h-8 rounded-full overflow-hidden"
              accessibilityLabel="Your profile"
            >
              <Avatar uri={profile?.avatarUrl} name={profile?.name || profile?.username} size="sm" />
            </Pressable>
          </View>
        </View>

        {/* Segmented Pill Feed Switcher */}
        <View className="flex-row gap-1 rounded-full bg-light-surface-container/75 dark:bg-dark-surface-container/75 p-1">
          {FEED_TABS.map((tab) => {
            const active = feedTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  setFeedTab(tab.key);
                  setNewPostCount(0);
                }}
                className={`${tab.flexClass} py-1.5 px-2 rounded-full items-center justify-center ${
                  active ? 'bg-light-primary dark:bg-dark-primary' : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-white dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-1 relative">
        {/* Floating "X new posts" Pill */}
        {newPostCount > 0 ? (
          <View className="absolute top-3 left-0 right-0 z-20 items-center pointer-events-box-none">
            <Pressable
              onPress={handleRefreshAndScrollTop}
              className="flex-row items-center gap-1.5 rounded-full bg-light-primary dark:bg-dark-primary px-4 py-1.5 shadow-lg"
            >
              <ArrowUp size={14} color={palette.onPrimary} />
              <Text className="text-xs font-semibold text-white dark:text-dark-on-primary">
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
          initialNumToRender={5}
          removeClippedSubviews
          contentContainerStyle={{ paddingBottom: 108 }}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={100}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          ListHeaderComponent={
            <View className="gap-3.5 pb-4">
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

              <ListeningNow />
              {/* Inline Quick Composer Pill */}
              <Pressable
                onPress={() => setCreateOpen(true)}
                className="mx-4 flex-row items-center gap-3 rounded-full p-2 pl-3 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/40 shadow-sm active:opacity-85"
              >
                <Avatar
                  uri={profile?.avatarUrl}
                  name={profile?.name || profile?.username}
                  size="sm"
                />
                <Text className="flex-1 text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  What&apos;s happening?
                </Text>
                <View className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                  <ImagePlus size={17} color={palette.onSurfaceVariant} />
                </View>
              </Pressable>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={activeQuery.isRefetching}
              onRefresh={handleRefreshAndScrollTop}
              tintColor={palette.primary}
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
              <FeedSkeletonList count={3} />
            ) : (
              <View className="py-6 gap-4">
                <View className="mx-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-1.5">
                  <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                    Your feed is quiet
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    {feedTab === 'following-tags'
                      ? 'Posts matching your followed hashtags will appear here.'
                      : 'Follow creators or create your first post to get started.'}
                  </Text>
                </View>

                {renderSuggestionsCarousel()}
              </View>
            )
          }
          ListFooterComponent={
            <View className="gap-3">
              {posts.length > 0 ? renderSuggestionsCarousel() : null}
              {activeQuery.isFetchingNextPage ? (
                <View className="py-3 flex-row items-center justify-center gap-2">
                  <ActivityIndicator size="small" color={palette.primary} />
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Loading more posts...
                  </Text>
                </View>
              ) : null}
            </View>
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

      <AppMenuModal
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        onCreatePost={() => setCreateOpen(true)}
      />

      <CreatePostModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['feed'] })}
      />
    </Screen>
  );
}
