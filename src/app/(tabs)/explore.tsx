import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Compass,
  Film,
  Flame,
  Hash,
  Heart,
  Layers,
  Play,
  Radio,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { useProfile } from '@/hooks/useProfile';
import { analyticsApi } from '@/lib/analytics-api';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import type { DiscoverSpaceItem, Post, ReelItem } from '@/types';

type ExploreTab = 'for_you' | 'trending' | 'people' | 'hashtags' | 'spaces';
type TrendingType = 'posts' | 'reels';
type TrendingPeriod = '24h' | '7d' | '30d';

const EXPLORE_TABS: Array<{ key: ExploreTab; label: string }> = [
  { key: 'for_you', label: 'For you' },
  { key: 'trending', label: 'Trending' },
  { key: 'people', label: 'People' },
  { key: 'hashtags', label: 'Hashtags' },
  { key: 'spaces', label: 'Spaces' },
];

function ExploreReelTile({
  reel,
  onPress,
}: {
  reel: ReelItem;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="w-40 h-56 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900 justify-between p-2.5"
    >
      {reel.thumbnailUrl ? (
        <Image
          source={{ uri: reel.thumbnailUrl }}
          className="absolute inset-0 w-full h-full opacity-85"
          resizeMode="cover"
        />
      ) : null}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1 rounded-full bg-black/60 px-2 py-0.5">
          <Film size={11} color="#ffffff" />
          <Text className="text-[10px] font-semibold text-white">Reel</Text>
        </View>
        <View className="flex-row items-center gap-1 rounded-full bg-black/60 px-2 py-0.5">
          <Play size={10} color="#ffffff" />
          <Text className="text-[10px] font-semibold text-white">{reel.viewCount}</Text>
        </View>
      </View>

      <View className="rounded-xl bg-black/55 px-2 py-1.5">
        <Text className="text-xs font-semibold text-white" numberOfLines={2}>
          {reel.caption || `@${reel.author?.username || 'creator'}`}
        </Text>
        <View className="mt-1 flex-row items-center justify-between">
          <Text className="text-[10px] text-zinc-300 shrink" numberOfLines={1}>
            @{reel.author?.username || 'creator'}
          </Text>
          <View className="flex-row items-center gap-1">
            <Heart size={10} color="#ef4444" />
            <Text className="text-[10px] text-zinc-200">{reel.likeCount}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function ExploreTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [activeTab, setActiveTab] = React.useState<ExploreTab>('for_you');
  const [trendingType, setTrendingType] = React.useState<TrendingType>('posts');
  const [trendingPeriod, setTrendingPeriod] = React.useState<TrendingPeriod>('7d');

  const [followedUsers, setFollowedUsers] = React.useState<Set<string>>(new Set());
  const [followedTags, setFollowedTags] = React.useState<Set<string>>(new Set());
  const [joinedSpaces, setJoinedSpaces] = React.useState<Set<string>>(new Set());
  const [pendingSpaces, setPendingSpaces] = React.useState<Set<string>>(new Set());
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);
  const impressedRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  // Tab 1: For you posts + reels
  const forYouPostsQuery = useQuery({
    queryKey: ['explore', 'trending', 'posts', '7d', 20],
    queryFn: () => exploreApi.getTrending({ type: 'posts', period: '7d', limit: 20 }),
  });

  const forYouReelsQuery = useQuery({
    queryKey: ['explore', 'trending', 'reels', '7d', 10],
    queryFn: () => exploreApi.getTrending({ type: 'reels', period: '7d', limit: 10 }),
  });

  // Tab 2: Trending filtered
  const trendingTabQuery = useQuery({
    queryKey: ['explore', 'trending', trendingType, trendingPeriod, 25],
    queryFn: () =>
      exploreApi.getTrending({
        type: trendingType,
        period: trendingPeriod,
        limit: 25,
      }),
    enabled: !debouncedQuery && activeTab === 'trending',
  });

  // Tab 3: People (ML recommended fallback to suggestions)
  const peopleQuery = useQuery({
    queryKey: ['explore', 'people'],
    queryFn: async () => {
      try {
        const res = await socialApi.getRecommendedUsers(20);
        if (res.users && res.users.length > 0) {
          return res.users.map((u) => ({
            userId: u.userId,
            username: u.username,
            name: u.name,
            avatarUrl: u.avatarUrl,
            verified: u.verified,
            followerCount: u.followerCount,
            mutualFollowers: u.mutualFollowers,
            contextLabel:
              u.reason === 'followed_by_friends'
                ? u.mutualFollowers > 0
                  ? `Followed by ${u.mutualFollowers} mutual`
                  : 'Followed by friends'
                : u.reason === 'similar_interests'
                  ? 'Similar interests'
                  : 'Popular now',
          }));
        }
      } catch {
        // Fallback to core explore suggestions
      }
      return exploreApi.getSuggestions(20);
    },
  });

  // Tab 4: Trending Hashtags
  const hashtagsQuery = useQuery({
    queryKey: ['explore', 'hashtags'],
    queryFn: () => socialApi.getTrendingHashtags(25),
  });

  // Tab 5 & Search: Spaces discovery
  const spacesQuery = useQuery({
    queryKey: ['explore', 'spaces', debouncedQuery],
    queryFn: () =>
      spacesApi.discoverSpaces({
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
        limit: debouncedQuery ? 8 : 25,
      }),
    enabled: Boolean(debouncedQuery) || activeTab === 'spaces',
  });

  // Search Mode: Users & Posts
  const searchUsersQuery = useQuery({
    queryKey: ['explore', 'search-users', debouncedQuery],
    queryFn: () => socialApi.searchUsers(debouncedQuery, 12),
    enabled: debouncedQuery.length > 0,
  });

  const searchPostsQuery = useQuery({
    queryKey: ['explore', 'search-posts', debouncedQuery],
    queryFn: () => exploreApi.searchSocial({ q: debouncedQuery, type: 'posts', limit: 20 }),
    enabled: debouncedQuery.length > 0,
  });

  const handleFollowUser = async (userId: string) => {
    setFollowedUsers((prev) => new Set(prev).add(userId));
    try {
      await socialApi.followUser(userId, debouncedQuery ? 'search' : 'explore');
    } catch {
      setFollowedUsers((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const handleToggleHashtagFollow = async (tag: string) => {
    const clean = tag.toLowerCase();
    const currentlyFollowed = followedTags.has(clean);
    setFollowedTags((prev) => {
      const next = new Set(prev);
      if (currentlyFollowed) next.delete(clean);
      else next.add(clean);
      return next;
    });
    try {
      if (currentlyFollowed) await socialApi.unfollowHashtag(clean);
      else await socialApi.followHashtag(clean);
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    } catch (err) {
      setFollowedTags((prev) => {
        const next = new Set(prev);
        if (currentlyFollowed) next.add(clean);
        else next.delete(clean);
        return next;
      });
      showToast('Action failed', (err as Error).message || 'Could not update hashtag.', 'error');
    }
  };

  const handleSpaceAction = async (space: DiscoverSpaceItem) => {
    if (space.joined || joinedSpaces.has(space.id)) {
      router.push(`/spaces/${space.id}`);
      return;
    }
    try {
      const res = await spacesApi.requestJoinSpace(space.id);
      if (res.joined || res.alreadyMember || res.status === 'joined') {
        setJoinedSpaces((prev) => new Set(prev).add(space.id));
        queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
        router.push(`/spaces/${space.id}`);
      } else {
        setPendingSpaces((prev) => new Set(prev).add(space.id));
        showToast('Request sent', `Waiting for approval to join ${space.name}.`, 'success');
      }
    } catch (err) {
      showToast('Could not join', (err as Error).message || 'Please try again.', 'error');
    }
  };

  const refreshAll = () => {
    void forYouPostsQuery.refetch();
    void forYouReelsQuery.refetch();
    void trendingTabQuery.refetch();
    void peopleQuery.refetch();
    void hashtagsQuery.refetch();
    void spacesQuery.refetch();
  };

  const viewabilityConfig = React.useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onViewableItemsChanged = React.useRef(
    ({ viewableItems }: { viewableItems: Array<{ item: Post; isViewable?: boolean | null }> }) => {
      for (const entry of viewableItems) {
        const p = entry.item;
        if (!entry.isViewable || !p?.id || impressedRef.current.has(p.id)) continue;
        impressedRef.current.add(p.id);
        void analyticsApi
          .recordImpression({ contentType: 'post', contentId: p.id, source: 'explore' })
          .catch(() => undefined);
      }
    }
  ).current;

  const renderSpaceRow = (space: DiscoverSpaceItem) => {
    const isJoined = space.joined || joinedSpaces.has(space.id);
    const isPending = space.pendingRequest || pendingSpaces.has(space.id);
    return (
      <Pressable
        key={space.id}
        onPress={() => router.push(`/spaces/${space.id}`)}
        className="mx-4 mb-2.5 flex-row items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5"
      >
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <SpaceIconBadge space={space} size="md" />
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1">
              <Text
                className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                numberOfLines={1}
              >
                {space.name}
              </Text>
              {space.verified ? <BadgeCheck size={14} color="#3b82f6" /> : null}
            </View>
            {space.description ? (
              <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
                {space.description}
              </Text>
            ) : null}
            <Text className="text-[11px] text-zinc-500 mt-1">
              {space.memberCount} members
              {space.category ? ` · ${space.category}` : ''}
            </Text>
          </View>
        </View>
        <Button
          size="sm"
          variant={isJoined ? 'outline' : isPending ? 'secondary' : 'primary'}
          title={isJoined ? 'Open' : isPending ? 'Pending' : 'Join'}
          disabled={isPending && !isJoined}
          onPress={() => {
            void handleSpaceAction(space);
          }}
        />
      </Pressable>
    );
  };

  const renderPostItem = ({ item }: { item: Post }) => (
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
        queryClient.invalidateQueries({ queryKey: ['explore'] });
      }}
    />
  );

  // Determine main list data when rendering For You, Trending (Posts), or Search (Posts)
  const renderTabBody = () => {
    if (debouncedQuery) {
      const searchPosts = (searchPostsQuery.data?.items || []) as Post[];
      const searchUsers = searchUsersQuery.data || [];
      const searchSpaces = spacesQuery.data?.data || [];

      return (
        <FlatList
          data={searchPosts}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderItem={renderPostItem}
          refreshControl={
            <RefreshControl
              refreshing={searchPostsQuery.isRefetching}
              onRefresh={() => {
                void searchUsersQuery.refetch();
                void searchPostsQuery.refetch();
                void spacesQuery.refetch();
              }}
            />
          }
          ListHeaderComponent={
            <View>
              {searchUsers.length > 0 ? (
                <View className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 gap-2.5">
                  <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    People
                  </Text>
                  {searchUsers.map((u) => {
                    const isFollowing = u.isFollowedByViewer || followedUsers.has(u.userId);
                    return (
                      <Pressable
                        key={u.userId}
                        onPress={() => router.push(`/users/${u.userId}` as never)}
                        className="flex-row items-center justify-between py-1.5"
                      >
                        <View className="flex-row items-center gap-2.5 flex-1 min-w-0 mr-2">
                          <Avatar uri={u.avatarUrl} name={u.name || u.username} size="md" />
                          <View className="flex-1 min-w-0">
                            <View className="flex-row items-center gap-1">
                              <Text
                                className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                                numberOfLines={1}
                              >
                                {u.name || u.username}
                              </Text>
                              {u.verified ? <BadgeCheck size={14} color="#3b82f6" /> : null}
                            </View>
                            <Text className="text-xs text-zinc-500" numberOfLines={1}>
                              @{u.username}
                            </Text>
                          </View>
                        </View>
                        {!isFollowing && u.userId !== profile?.userId ? (
                          <Button
                            title="Follow"
                            size="sm"
                            onPress={() => {
                              void handleFollowUser(u.userId);
                            }}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {searchSpaces.length > 0 ? (
                <View className="pt-3 pb-1 border-b border-zinc-200 dark:border-zinc-800">
                  <Text className="px-4 mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Spaces
                  </Text>
                  {searchSpaces.map(renderSpaceRow)}
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            searchPostsQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : searchUsers.length === 0 && searchSpaces.length === 0 ? (
              <View className="py-16 px-6 items-center gap-2">
                <Compass size={28} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No results for &quot;{debouncedQuery}&quot;
                </Text>
              </View>
            ) : undefined
          }
        />
      );
    }

    if (activeTab === 'people') {
      const suggestions = peopleQuery.data || [];
      return (
        <FlatList
          data={suggestions}
          keyExtractor={(item) => item.userId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={peopleQuery.isRefetching}
              onRefresh={() => {
                void peopleQuery.refetch();
              }}
            />
          }
          renderItem={({ item }) => {
            const followed = followedUsers.has(item.userId);
            return (
              <Pressable
                onPress={() => router.push(`/users/${item.userId}` as never)}
                className="mx-4 mb-2.5 flex-row items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5"
              >
                <View className="flex-row items-center gap-3 flex-1 min-w-0">
                  <Avatar uri={item.avatarUrl} name={item.name || item.username} size="md" />
                  <View className="flex-1 min-w-0">
                    <View className="flex-row items-center gap-1">
                      <Text
                        className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                        numberOfLines={1}
                      >
                        {item.name || item.username}
                      </Text>
                      {item.verified ? <BadgeCheck size={14} color="#3b82f6" /> : null}
                    </View>
                    <Text className="text-xs text-zinc-500" numberOfLines={1}>
                      @{item.username} · {item.followerCount} followers
                    </Text>
                    {item.contextLabel ? (
                      <Text className="mt-0.5 text-[11px] font-medium text-blue-500" numberOfLines={1}>
                        {item.contextLabel}
                      </Text>
                    ) : null}
                  </View>
                </View>
                {item.userId !== profile?.userId ? (
                  <Button
                    size="sm"
                    variant={followed ? 'secondary' : 'primary'}
                    title={followed ? 'Following' : 'Follow'}
                    disabled={followed}
                    onPress={() => {
                      void handleFollowUser(item.userId);
                    }}
                  >
                    {!followed ? <UserPlus size={12} color="#71717a" /> : null}
                  </Button>
                ) : null}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            peopleQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : (
              <View className="py-16 px-6 items-center gap-2">
                <Users size={28} color="#71717a" />
                <Text className="text-sm text-zinc-500">No creator suggestions right now.</Text>
              </View>
            )
          }
        />
      );
    }

    if (activeTab === 'hashtags') {
      const tags = hashtagsQuery.data || [];
      return (
        <FlatList
          data={tags}
          keyExtractor={(item) => item.tag}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={hashtagsQuery.isRefetching}
              onRefresh={() => {
                void hashtagsQuery.refetch();
              }}
            />
          }
          renderItem={({ item, index }) => {
            const followed = followedTags.has(item.tag.toLowerCase());
            return (
              <Pressable
                onPress={() => router.push(`/hashtag/${encodeURIComponent(item.tag)}` as never)}
                className="mx-4 mb-2.5 flex-row items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5"
              >
                <View className="flex-row items-center gap-3 flex-1">
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-blue-500/10">
                    <Text className="text-xs font-bold text-blue-500">#{index + 1}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      #{item.tag}
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      {item.postCount} {item.postCount === 1 ? 'post' : 'posts'} this week
                    </Text>
                  </View>
                </View>
                <Button
                  size="sm"
                  variant={followed ? 'secondary' : 'outline'}
                  title={followed ? 'Following' : 'Follow'}
                  onPress={() => {
                    void handleToggleHashtagFollow(item.tag);
                  }}
                />
              </Pressable>
            );
          }}
          ListEmptyComponent={
            hashtagsQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : (
              <View className="py-16 px-6 items-center gap-2">
                <Hash size={28} color="#71717a" />
                <Text className="text-sm text-zinc-500">No trending hashtags yet.</Text>
              </View>
            )
          }
        />
      );
    }

    if (activeTab === 'spaces') {
      const list = spacesQuery.data?.data || [];
      return (
        <FlatList
          data={list}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={spacesQuery.isRefetching}
              onRefresh={() => {
                void spacesQuery.refetch();
              }}
            />
          }
          renderItem={({ item }) => renderSpaceRow(item)}
          ListEmptyComponent={
            spacesQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : (
              <View className="py-16 px-6 items-center gap-2">
                <Layers size={28} color="#71717a" />
                <Text className="text-sm text-zinc-500">No public spaces available yet.</Text>
              </View>
            )
          }
        />
      );
    }

    if (activeTab === 'trending') {
      const filterHeader = (
        <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2.5">
          <View className="flex-row gap-2">
            {(['posts', 'reels'] as TrendingType[]).map((t) => {
              const selected = trendingType === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTrendingType(t)}
                  className={`flex-1 rounded-xl border py-2 items-center ${
                    selected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold capitalize ${
                      selected
                        ? 'text-white dark:text-zinc-900'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {t}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row gap-2">
            {(['24h', '7d', '30d'] as TrendingPeriod[]).map((p) => {
              const selected = trendingPeriod === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setTrendingPeriod(p)}
                  className={`flex-1 rounded-full border py-1.5 items-center ${
                    selected
                      ? 'border-blue-500 bg-blue-500/15'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-semibold ${
                      selected ? 'text-blue-500' : 'text-zinc-500'
                    }`}
                  >
                    Last {p}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      );

      if (trendingType === 'reels') {
        const reels = (trendingTabQuery.data?.items || []) as ReelItem[];
        return (
          <View className="flex-1">
            {filterHeader}
            <FlatList
              data={reels}
              keyExtractor={(r) => r.id}
              numColumns={2}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
              contentContainerStyle={{ paddingTop: 12, paddingBottom: 32, gap: 12 }}
              refreshControl={
                <RefreshControl
                  refreshing={trendingTabQuery.isRefetching}
                  onRefresh={() => {
                    void trendingTabQuery.refetch();
                  }}
                />
              }
              renderItem={({ item }) => (
                <View className="flex-1">
                  <ExploreReelTile
                    reel={item}
                    onPress={() => router.push('/(tabs)/reels' as never)}
                  />
                </View>
              )}
              ListEmptyComponent={
                trendingTabQuery.isLoading ? (
                  <ActivityIndicator className="my-12" />
                ) : (
                  <View className="py-16 items-center gap-2">
                    <Film size={28} color="#71717a" />
                    <Text className="text-sm text-zinc-500">
                      No trending reels in the last {trendingPeriod}.
                    </Text>
                  </View>
                )
              }
            />
          </View>
        );
      }

      const posts = (trendingTabQuery.data?.items || []) as Post[];
      return (
        <View className="flex-1">
          {filterHeader}
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            renderItem={renderPostItem}
            viewabilityConfig={viewabilityConfig}
            onViewableItemsChanged={onViewableItemsChanged}
            refreshControl={
              <RefreshControl
                refreshing={trendingTabQuery.isRefetching}
                onRefresh={() => {
                  void trendingTabQuery.refetch();
                }}
              />
            }
            ListEmptyComponent={
              trendingTabQuery.isLoading ? (
                <ActivityIndicator className="my-12" />
              ) : (
                <View className="py-16 items-center gap-2">
                  <Flame size={28} color="#71717a" />
                  <Text className="text-sm text-zinc-500">
                    No trending posts in the last {trendingPeriod}.
                  </Text>
                </View>
              )
            }
          />
        </View>
      );
    }

    // Default: For you (Picked for you · Last 7 days: Trending Reels strip + Posts)
    const forYouPosts = (forYouPostsQuery.data?.items || []) as Post[];
    const forYouReels = (forYouReelsQuery.data?.items || []) as ReelItem[];

    return (
      <FlatList
        data={forYouPosts}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        windowSize={5}
        maxToRenderPerBatch={4}
        renderItem={renderPostItem}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        refreshControl={
          <RefreshControl
            refreshing={forYouPostsQuery.isRefetching}
            onRefresh={refreshAll}
          />
        }
        ListHeaderComponent={
          <View>
            <View className="px-4 pt-3 pb-2 flex-row items-center gap-1.5">
              <Sparkles size={14} color="#3b82f6" />
              <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Picked For You · Last 7 Days
              </Text>
            </View>

            {forYouReels.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="px-4 pb-3 gap-3"
                className="border-b border-zinc-200 dark:border-zinc-800"
              >
                {forYouReels.map((r) => (
                  <ExploreReelTile
                    key={r.id}
                    reel={r}
                    onPress={() => router.push('/(tabs)/reels' as never)}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          forYouPostsQuery.isLoading ? (
            <ActivityIndicator className="my-14" />
          ) : (
            <View className="py-16 px-6 items-center gap-2">
              <Compass size={28} color="#71717a" />
              <Text className="text-sm text-zinc-500">Nothing to explore yet.</Text>
            </View>
          )
        }
      />
    );
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Search Bar */}
      <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2.5">
        <View className="flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
            <Search size={17} color="#71717a" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search people, posts, #hashtags, or spaces..."
              placeholderTextColor="#71717a"
              className="flex-1 text-sm text-zinc-900 dark:text-zinc-100"
              autoCapitalize="none"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')}>
                <X size={16} color="#71717a" />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/live' as never)}
            className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Live streams"
          >
            <Radio size={17} color="#ef4444" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/find-friends' as never)}
            className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Find friends"
          >
            <UserPlus size={17} color="#71717a" />
          </Pressable>
        </View>

        {/* 5 Web Explore Tabs */}
        {!debouncedQuery ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {EXPLORE_TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  className={`px-3.5 py-1.5 rounded-full border ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active
                        ? 'text-white dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <View className="flex-1">{renderTabBody()}</View>

      <CommentsModal
        post={commentsPost}
        visible={Boolean(commentsPost)}
        onClose={() => setCommentsPost(null)}
      />
    </Screen>
  );
}
