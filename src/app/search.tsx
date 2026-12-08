import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  FileText,
  Film,
  Hash,
  Layers,
  Radio,
  Search,
  User,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { exploreApi } from '@/lib/explore-api';
import { buildReelRoute } from '@/lib/reels-utils';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import type { LiveStreamDTO } from '@/lib/live-api';
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  GLOBAL_SEARCH_TABS,
  removeRecentSearch,
  type GlobalSearchTab,
} from '@/lib/search-utils';
import type { DiscoverSpaceItem, Post, ReelItem } from '@/types';

export default function GlobalSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === 'string' ? params.q : '';

  const [inputVal, setInputVal] = React.useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = React.useState(initialQuery);
  const [activeTab, setActiveTab] = React.useState<GlobalSearchTab>('all');
  const [recentSearches, setRecentSearches] = React.useState<string[]>([]);

  React.useEffect(() => {
    void getRecentSearches().then(setRecentSearches);
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const clean = inputVal.trim();
      setDebouncedQuery(clean);
      if (clean) {
        void addRecentSearch(clean).then(setRecentSearches);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [inputVal]);

  const trimmed = debouncedQuery.trim();
  const hasQuery = trimmed.length > 0;
  const cleanTag = trimmed.replace(/^#/, '').toLowerCase();
  const limit = activeTab === 'all' ? 6 : 20;

  const usersQuery = useQuery({
    queryKey: ['global-search', 'users', trimmed, limit],
    queryFn: () => socialApi.searchUsers(trimmed, limit),
    enabled: hasQuery && (activeTab === 'all' || activeTab === 'users'),
    staleTime: 15_000,
  });

  const postsQuery = useQuery({
    queryKey: ['global-search', 'posts', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'posts', limit }),
    enabled: hasQuery && (activeTab === 'all' || activeTab === 'posts'),
    staleTime: 15_000,
  });

  const reelsQuery = useQuery({
    queryKey: ['global-search', 'reels', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'reels', limit }),
    enabled: hasQuery && (activeTab === 'all' || activeTab === 'reels'),
    staleTime: 15_000,
  });

  const liveQuery = useQuery({
    queryKey: ['global-search', 'live', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'live', limit }),
    enabled: hasQuery && (activeTab === 'all' || activeTab === 'live'),
    staleTime: 10_000,
  });

  const hashtagsQuery = useQuery({
    queryKey: ['global-search', 'hashtags'],
    queryFn: () => socialApi.getTrendingHashtags(30),
    enabled: activeTab === 'hashtags' || (activeTab === 'all' && hasQuery) || !hasQuery,
    staleTime: 30_000,
  });

  const spacesQuery = useQuery({
    queryKey: ['global-search', 'spaces', trimmed, limit],
    queryFn: () => spacesApi.discoverSpaces({ q: trimmed, limit }),
    enabled: hasQuery && (activeTab === 'all' || activeTab === 'spaces'),
    staleTime: 15_000,
  });

  const hashtags = React.useMemo(() => {
    const trending = hashtagsQuery.data ?? [];
    if (!cleanTag) return trending.slice(0, 10);
    const filtered = trending.filter((t) => t.tag.toLowerCase().includes(cleanTag));
    if (
      /^[a-z0-9_]{1,50}$/.test(cleanTag) &&
      !filtered.some((t) => t.tag.toLowerCase() === cleanTag)
    ) {
      return [{ tag: cleanTag, postCount: 0 }, ...filtered].slice(0, limit);
    }
    return filtered.slice(0, limit);
  }, [cleanTag, hashtagsQuery.data, limit]);

  const users = usersQuery.data ?? [];
  const posts = (postsQuery.data?.items ?? []) as Post[];
  const reels = (reelsQuery.data?.items ?? []) as ReelItem[];
  const liveStreams = (liveQuery.data?.items ?? []) as LiveStreamDTO[];
  const spaces = (spacesQuery.data?.data ?? []) as DiscoverSpaceItem[];

  const isLoading =
    (activeTab === 'all' || activeTab === 'users') && usersQuery.isLoading ||
    (activeTab === 'all' || activeTab === 'posts') && postsQuery.isLoading ||
    (activeTab === 'all' || activeTab === 'reels') && reelsQuery.isLoading ||
    (activeTab === 'all' || activeTab === 'live') && liveQuery.isLoading ||
    (activeTab === 'all' || activeTab === 'spaces') && spacesQuery.isLoading;

  const hasAnyResults =
    users.length > 0 ||
    posts.length > 0 ||
    reels.length > 0 ||
    liveStreams.length > 0 ||
    hashtags.length > 0 ||
    spaces.length > 0;

  return (
    <Screen edges={['top', 'bottom']}>
      {/* Search Bar Header */}
      <View className="px-4 py-3 bg-white dark:bg-zinc-950 gap-2.5">
        <View className="flex-row items-center gap-2.5">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View className="flex-1 flex-row items-center gap-2 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2">
            <Search size={16} color="#71717a" />
            <TextInput
              value={inputVal}
              onChangeText={setInputVal}
              autoFocus
              placeholder="Search people, posts, reels, live, spaces..."
              placeholderTextColor="#71717a"
              className="flex-1 text-sm text-zinc-900 dark:text-zinc-100 py-0"
              returnKeyType="search"
            />
            {inputVal ? (
              <Pressable onPress={() => setInputVal('')} className="p-0.5">
                <X size={15} color="#71717a" />
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {GLOBAL_SEARCH_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                className={`rounded-full px-3.5 py-1.5 ${
                  active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {!hasQuery && activeTab !== 'hashtags' ? (
          <View className="gap-5">
            {/* Recent Searches */}
            {recentSearches.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center justify-between px-1">
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Recent Searches
                  </Text>
                  <Pressable
                    onPress={() => {
                      void clearRecentSearches();
                      setRecentSearches([]);
                    }}
                  >
                    <Text className="text-xs font-medium text-zinc-500">Clear all</Text>
                  </Pressable>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {recentSearches.map((item, idx) => (
                    <View key={item}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-11" />
                      ) : null}
                      <Pressable
                        onPress={() => setInputVal(item)}
                        className="flex-row items-center justify-between px-3.5 py-3"
                      >
                        <View className="flex-row items-center gap-3 flex-1">
                          <Clock size={15} color="#71717a" />
                          <Text className="text-sm text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                            {item}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => void removeRecentSearch(item).then(setRecentSearches)}
                          className="p-1"
                        >
                          <X size={14} color="#71717a" />
                        </Pressable>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Trending Hashtags */}
            {hashtags.length > 0 ? (
              <View className="gap-2">
                <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Trending Hashtags
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {hashtags.map((tag) => (
                    <Pressable
                      key={tag.tag}
                      onPress={() => router.push(`/hashtag/${encodeURIComponent(tag.tag)}` as never)}
                      className="flex-row items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2"
                    >
                      <Hash size={13} color="#71717a" />
                      <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {tag.tag}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : isLoading ? (
          <CardListSkeleton count={5} />
        ) : !hasAnyResults ? (
          <View className="py-16 items-center gap-1.5">
            <Search size={24} color="#71717a" />
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              No results found
            </Text>
            <Text className="text-xs text-zinc-500">
              Try a different keyword or switch tabs above.
            </Text>
          </View>
        ) : (
          <View className="gap-5">
            {/* Live Streams */}
            {(activeTab === 'all' || activeTab === 'live') && liveStreams.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <Radio size={13} color="#ef4444" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Live
                  </Text>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {liveStreams.map((stream, idx) => (
                    <View key={stream.id}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-14" />
                      ) : null}
                      <Pressable
                        onPress={() => router.push('/live' as never)}
                        className="flex-row items-center gap-3 px-3.5 py-3"
                      >
                        <Avatar
                          uri={stream.host?.avatarUrl}
                          name={stream.host?.name || stream.host?.username}
                          size="sm"
                        />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                            numberOfLines={1}
                          >
                            {stream.title}
                          </Text>
                          <Text className="text-xs text-zinc-500" numberOfLines={1}>
                            @{stream.host?.username || 'host'} · {stream.viewerCount} watching
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Users */}
            {(activeTab === 'all' || activeTab === 'users') && users.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <User size={13} color="#71717a" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    People
                  </Text>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {users.map((u, idx) => (
                    <View key={u.userId}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-14" />
                      ) : null}
                      <Pressable
                        onPress={() => router.push(`/users/${u.userId}` as never)}
                        className="flex-row items-center gap-3 px-3.5 py-3"
                      >
                        <Avatar uri={u.avatarUrl} name={u.name || u.username} size="sm" />
                        <View className="flex-1 min-w-0">
                          <View className="flex-row items-center gap-1">
                            <Text
                              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                              numberOfLines={1}
                            >
                              {u.name || u.username}
                            </Text>
                            {u.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                          </View>
                          <Text className="text-xs text-zinc-500" numberOfLines={1}>
                            @{u.username}
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Posts */}
            {(activeTab === 'all' || activeTab === 'posts') && posts.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <FileText size={13} color="#71717a" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Posts
                  </Text>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {posts.map((post, idx) => (
                    <View key={post.id}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-14" />
                      ) : null}
                      <Pressable
                        onPress={() => router.push(`/posts/${post.id}` as never)}
                        className="flex-row items-center gap-3 px-3.5 py-3"
                      >
                        <Avatar
                          uri={post.author?.avatarUrl}
                          name={post.author?.name || post.author?.username}
                          size="sm"
                        />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                            numberOfLines={2}
                          >
                            {post.body}
                          </Text>
                          <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
                            @{post.author?.username || 'user'} · {post.likeCount} likes
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Reels */}
            {(activeTab === 'all' || activeTab === 'reels') && reels.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <Film size={13} color="#71717a" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Reels
                  </Text>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {reels.map((reel, idx) => (
                    <View key={reel.id}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-14" />
                      ) : null}
                      <Pressable
                        onPress={() =>
                          router.push(buildReelRoute(reel.id, reel.author?.userId) as never)
                        }
                        className="flex-row items-center gap-3 px-3.5 py-3"
                      >
                        <Avatar
                          uri={reel.author?.avatarUrl}
                          name={reel.author?.name || reel.author?.username}
                          size="sm"
                        />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                            numberOfLines={1}
                          >
                            {reel.caption || `@${reel.author?.username || 'creator'} Reel`}
                          </Text>
                          <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
                            {reel.viewCount} views · {reel.likeCount} likes
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Hashtags */}
            {(activeTab === 'all' || activeTab === 'hashtags') && hashtags.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <Hash size={13} color="#71717a" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Hashtags
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {hashtags.map((tag) => (
                    <Pressable
                      key={tag.tag}
                      onPress={() => router.push(`/hashtag/${encodeURIComponent(tag.tag)}` as never)}
                      className="flex-row items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2"
                    >
                      <Hash size={13} color="#71717a" />
                      <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {tag.tag}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Spaces */}
            {(activeTab === 'all' || activeTab === 'spaces') && spaces.length > 0 ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-1.5 px-1">
                  <Layers size={13} color="#71717a" />
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Spaces
                  </Text>
                </View>
                <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
                  {spaces.map((space, idx) => (
                    <View key={space.id}>
                      {idx > 0 ? (
                        <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-14" />
                      ) : null}
                      <Pressable
                        onPress={() => router.push(`/spaces/${space.id}` as never)}
                        className="flex-row items-center gap-3 px-3.5 py-3"
                      >
                        <SpaceIconBadge space={space} size="sm" />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                            numberOfLines={1}
                          >
                            {space.name}
                          </Text>
                          <Text className="text-xs text-zinc-500" numberOfLines={1}>
                            {space.memberCount} members
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
