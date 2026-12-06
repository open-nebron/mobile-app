import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, Plus } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { StoriesBar } from '@/components/feed/StoriesBar';
import { StoryViewerModal } from '@/components/feed/StoryViewerModal';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { CreatePostModal } from '@/components/feed/CreatePostModal';
import { useProfile } from '@/hooks/useProfile';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { storiesApi } from '@/lib/stories-api';
import type { Post, StoryGroup } from '@/types';

type FeedTab = 'for-you' | 'following';

export default function HomeTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const [feedTab, setFeedTab] = React.useState<FeedTab>('for-you');
  const [selectedStoryGroup, setSelectedStoryGroup] = React.useState<StoryGroup | null>(null);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  const storiesQuery = useQuery({
    queryKey: ['stories'],
    queryFn: () => storiesApi.getStories(),
  });

  const followingFeed = useInfiniteQuery({
    queryKey: ['feed', 'following'],
    queryFn: ({ pageParam }) =>
      socialApi.getFeed({ limit: 20, before: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.data.length > 0
        ? lastPage.data[lastPage.data.length - 1].createdAt
        : undefined,
    enabled: feedTab === 'following',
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

  const handleAddStory = async () => {
    const pick = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.85,
    });
    if (pick.canceled || !pick.assets[0]) return;
    const asset = pick.assets[0];
    try {
      await storiesApi.publishStoryAsset({
        uri: asset.uri,
        name: asset.fileName,
        mimeType: asset.mimeType,
        fileSize: asset.fileSize,
      });
      queryClient.invalidateQueries({ queryKey: ['stories'] });
    } catch {
      // Silent fallback
    }
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Top Bar */}
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5">
          <View className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
            <Text className="text-sm font-bold text-white dark:text-zinc-950">N</Text>
          </View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Nebron</Text>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => setCreateOpen(true)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Create post"
          >
            <Plus size={18} color="#71717a" />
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

      {/* For You / Following Switcher */}
      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {(['for-you', 'following'] as const).map((tab) => {
          const active = feedTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setFeedTab(tab)}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-sm font-semibold ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                }`}
              >
                {tab === 'for-you' ? 'For You' : 'Following'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <StoriesBar
            groups={storiesQuery.data?.groups || []}
            myAvatarUrl={profile?.avatarUrl}
            myName={profile?.name || profile?.username}
            onSelectGroup={setSelectedStoryGroup}
            onAddStory={handleAddStory}
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={activeQuery.isRefetching}
            onRefresh={() => {
              storiesQuery.refetch();
              activeQuery.refetch();
            }}
          />
        }
        onEndReached={() => {
          if (activeQuery.hasNextPage && !activeQuery.isFetchingNextPage) {
            activeQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          activeQuery.isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <View className="py-16 px-6 items-center gap-2">
              <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Your feed is quiet
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Follow creators or create your first post to get started.
              </Text>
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

      <StoryViewerModal
        group={selectedStoryGroup}
        onClose={() => setSelectedStoryGroup(null)}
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
