import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Hash, Search, UserPlus, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Post } from '@/types';

export default function ExploreTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const [query, setQuery] = React.useState('');
  const [selectedTag, setSelectedTag] = React.useState<string | null>(null);
  const [followedIds, setFollowedIds] = React.useState<Set<string>>(new Set());
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);

  const trendingTagsQuery = useQuery({
    queryKey: ['explore', 'hashtags'],
    queryFn: () => socialApi.getTrendingHashtags(12),
  });

  const suggestionsQuery = useQuery({
    queryKey: ['explore', 'suggestions'],
    queryFn: () => exploreApi.getSuggestions(10),
  });

  const trendingPostsQuery = useQuery({
    queryKey: ['explore', 'trending-posts'],
    queryFn: () => exploreApi.getTrending({ type: 'posts', period: '7d', limit: 20 }),
  });

  const hashtagPostsQuery = useQuery({
    queryKey: ['explore', 'hashtag-posts', selectedTag],
    queryFn: () => socialApi.getHashtagPosts(selectedTag!, { limit: 20 }),
    enabled: Boolean(selectedTag),
  });

  const searchUsersQuery = useQuery({
    queryKey: ['explore', 'search-users', query],
    queryFn: () => socialApi.searchUsers(query, 10),
    enabled: query.trim().length > 0,
  });

  const searchPostsQuery = useQuery({
    queryKey: ['explore', 'search-posts', query],
    queryFn: () => exploreApi.searchSocial({ q: query, type: 'posts', limit: 20 }),
    enabled: query.trim().length > 0,
  });

  const displayedPosts = React.useMemo(() => {
    if (query.trim().length > 0) {
      return (searchPostsQuery.data?.items || []) as Post[];
    }
    if (selectedTag) {
      return hashtagPostsQuery.data?.data || [];
    }
    return (trendingPostsQuery.data?.items || []) as Post[];
  }, [query, selectedTag, searchPostsQuery.data, hashtagPostsQuery.data, trendingPostsQuery.data]);

  const handleFollow = async (userId: string) => {
    try {
      await socialApi.followUser(userId, 'explore');
      setFollowedIds((prev) => new Set(prev).add(userId));
    } catch {
      // Ignore
    }
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Search Bar */}
      <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-3">
        <View className="flex-row items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
          <Search size={17} color="#71717a" />
          <TextInput
            value={query}
            onChangeText={(val) => {
              setQuery(val);
              if (val.trim()) setSelectedTag(null);
            }}
            placeholder="Search people, posts, or #hashtags..."
            placeholderTextColor="#71717a"
            className="flex-1 text-sm text-zinc-900 dark:text-zinc-100"
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <X size={16} color="#71717a" />
            </Pressable>
          )}
        </View>

        {/* Trending Hashtag Pills */}
        {trendingTagsQuery.data && trendingTagsQuery.data.length > 0 && !query.trim() && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {trendingTagsQuery.data.map((t) => {
              const active = selectedTag === t.tag;
              return (
                <Pressable
                  key={t.tag}
                  onPress={() => setSelectedTag(active ? null : t.tag)}
                  className={`flex-row items-center gap-1 px-3 py-1.5 rounded-full border ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                  }`}
                >
                  <Hash size={12} color={active ? '#a1a1aa' : '#71717a'} />
                  <Text
                    className={`text-xs font-medium ${
                      active
                        ? 'text-white dark:text-zinc-950'
                        : 'text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {t.tag}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      <FlatList
        data={displayedPosts}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={trendingPostsQuery.isRefetching}
            onRefresh={() => {
              trendingTagsQuery.refetch();
              suggestionsQuery.refetch();
              trendingPostsQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          query.trim().length > 0 && searchUsersQuery.data && searchUsersQuery.data.length > 0 ? (
            <View className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 gap-2.5">
              <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                People
              </Text>
              {searchUsersQuery.data.map((u) => (
                <Pressable
                  key={u.userId}
                  onPress={() => router.push(`/users/${u.userId}` as never)}
                  className="flex-row items-center justify-between py-1.5"
                >
                  <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                    <Avatar uri={u.avatarUrl} name={u.name || u.username} size="md" />
                    <View className="flex-1 min-w-0">
                      <View className="flex-row items-center gap-1">
                        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                          {u.name || u.username}
                        </Text>
                        {u.verified && <BadgeCheck size={14} color="#3b82f6" />}
                      </View>
                      <Text className="text-xs text-zinc-500" numberOfLines={1}>
                        @{u.username}
                      </Text>
                    </View>
                  </View>
                  {!u.isFollowedByViewer && !followedIds.has(u.userId) && u.userId !== profile?.userId && (
                    <Button
                      title="Follow"
                      size="sm"
                      onPress={() => handleFollow(u.userId)}
                    />
                  )}
                </Pressable>
              ))}
            </View>
          ) : !query.trim() && !selectedTag && suggestionsQuery.data && suggestionsQuery.data.length > 0 ? (
            <View className="border-b border-zinc-200 dark:border-zinc-800 py-3 gap-2">
              <Text className="px-4 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Suggested Creators
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="px-4 gap-3"
              >
                {suggestionsQuery.data.map((s) => (
                  <Pressable
                    key={s.userId}
                    onPress={() => router.push(`/users/${s.userId}` as never)}
                    className="w-36 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 items-center gap-2"
                  >
                    <Avatar uri={s.avatarUrl} name={s.name || s.username} size="lg" />
                    <View className="items-center">
                      <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                        {s.name || s.username}
                      </Text>
                      <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
                        @{s.username}
                      </Text>
                    </View>
                    <Button
                      title={followedIds.has(s.userId) ? 'Following' : 'Follow'}
                      size="sm"
                      variant={followedIds.has(s.userId) ? 'secondary' : 'primary'}
                      disabled={followedIds.has(s.userId)}
                      onPress={() => handleFollow(s.userId)}
                      className="w-full"
                    >
                      {!followedIds.has(s.userId) && <UserPlus size={12} color="#71717a" />}
                    </Button>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          trendingPostsQuery.isLoading ? (
            <View className="py-14 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <Text className="text-center text-sm text-zinc-500 py-14">
              No matching posts found.
            </Text>
          )
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            isOwnPost={item.author?.userId === profile?.userId}
            onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
            onToggleLike={async (p) => {
              if (p.likedByViewer) await socialApi.unlikePost(p.id);
              else await socialApi.likePost(p.id);
              queryClient.invalidateQueries({ queryKey: ['explore'] });
            }}
            onToggleSave={async (p) => {
              if (p.savedByViewer) await socialApi.unsavePost(p.id);
              else await socialApi.savePost(p.id);
              queryClient.invalidateQueries({ queryKey: ['explore'] });
            }}
            onOpenComments={setCommentsPost}
          />
        )}
      />

      <CommentsModal
        post={commentsPost}
        visible={Boolean(commentsPost)}
        onClose={() => setCommentsPost(null)}
      />
    </Screen>
  );
}
