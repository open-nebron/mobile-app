import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Film,
  Lock,
  QrCode,
  Settings,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { ProfileQrModal } from '@/components/profile/ProfileQrModal';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Post, ReelItem } from '@/types';

type ProfileTab = 'posts' | 'reels' | 'saved';

export default function OwnProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile, isLoading, isRefetching, refetch } = useProfile();

  const [tab, setTab] = React.useState<ProfileTab>('posts');
  const [qrOpen, setQrOpen] = React.useState(false);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);

  const postsQuery = useQuery({
    queryKey: ['user-posts', profile?.userId],
    queryFn: () => socialApi.getUserPosts(profile!.userId, 30),
    enabled: Boolean(profile?.userId),
  });

  const reelsQuery = useQuery({
    queryKey: ['user-reels', profile?.userId],
    queryFn: () => reelsApi.getUserReels(profile!.userId, 20),
    enabled: Boolean(profile?.userId && tab === 'reels'),
  });

  const savedQuery = useQuery({
    queryKey: ['saved-posts'],
    queryFn: () => socialApi.getSavedPosts(30),
    enabled: Boolean(profile?.userId && tab === 'saved'),
  });

  const handleToggleLike = async (post: Post) => {
    try {
      if (post.likedByViewer) await socialApi.unlikePost(post.id);
      else await socialApi.likePost(post.id);
      queryClient.invalidateQueries({ queryKey: ['user-posts', profile?.userId] });
      queryClient.invalidateQueries({ queryKey: ['saved-posts'] });
    } catch {
      // Ignore transient errors
    }
  };

  const handleToggleSave = async (post: Post) => {
    try {
      if (post.savedByViewer) await socialApi.unsavePost(post.id);
      else await socialApi.savePost(post.id);
      queryClient.invalidateQueries({ queryKey: ['user-posts', profile?.userId] });
      queryClient.invalidateQueries({ queryKey: ['saved-posts'] });
    } catch {
      // Ignore transient errors
    }
  };

  if (isLoading || !profile) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator />
      </Screen>
    );
  }

  const creatorEligible = isCreatorStudioEligible(profile);

  const header = (
    <View>
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-2">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View className="flex-row items-center gap-1">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              @{profile.username}
            </Text>
            {profile.verified ? <BadgeCheck size={15} color="#3b82f6" /> : null}
            {profile.isPrivate ? <Lock size={13} color="#71717a" /> : null}
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => setQrOpen(true)}
            className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
            accessibilityLabel="Share QR"
          >
            <QrCode size={18} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings' as never)}
            className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
            accessibilityLabel="Settings"
          >
            <Settings size={18} color="#71717a" />
          </Pressable>
        </View>
      </View>

      {/* Banner */}
      <View className="h-28 bg-zinc-200 dark:bg-zinc-900">
        {profile.bannerUrl ? (
          <Image source={{ uri: profile.bannerUrl }} className="w-full h-full" resizeMode="cover" />
        ) : null}
      </View>

      {/* Avatar + Actions */}
      <View className="px-4 pb-4 bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
        <View className="flex-row items-end justify-between -mt-9 mb-3">
          <View className="rounded-full p-1 bg-white dark:bg-zinc-950">
            <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="xl" />
          </View>
          <View className="flex-row items-center gap-2">
            {creatorEligible ? (
              <Button
                size="sm"
                variant="secondary"
                onPress={() => router.push('/analytics' as never)}
              >
                <View className="flex-row items-center gap-1.5">
                  <BarChart3 size={14} color="#3b82f6" />
                  <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Studio
                  </Text>
                </View>
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              title="Saved"
              onPress={() => router.push('/saved' as never)}
            />
            <Button
              size="sm"
              variant="outline"
              title="Edit Profile"
              onPress={() => router.push('/settings/edit-profile' as never)}
            />
          </View>
        </View>

        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          {profile.name || profile.username}
        </Text>
        <Text className="text-xs text-zinc-500">@{profile.username}</Text>

        {profile.bio ? (
          <Text className="mt-2 text-sm text-zinc-800 dark:text-zinc-200 leading-5">
            {profile.bio}
          </Text>
        ) : null}
        {profile.link ? (
          <Text className="mt-1 text-xs text-blue-500" numberOfLines={1}>
            {profile.link}
          </Text>
        ) : null}

        {/* Stats */}
        <View className="mt-4 flex-row items-center gap-6">
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {profile.postCount ?? (postsQuery.data?.length || 0)}
            </Text>
            <Text className="text-xs text-zinc-500">Posts</Text>
          </View>
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {profile.followerCount ?? 0}
            </Text>
            <Text className="text-xs text-zinc-500">Followers</Text>
          </View>
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {profile.followingCount ?? 0}
            </Text>
            <Text className="text-xs text-zinc-500">Following</Text>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {(['posts', 'reels', 'saved'] as ProfileTab[]).map((key) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold uppercase tracking-wide ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                }`}
              >
                {key}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (tab === 'reels') {
    const reels: ReelItem[] = reelsQuery.data?.items || [];
    return (
      <Screen edges={['top']}>
        <FlatList
          data={reels}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push('/(tabs)/reels' as never)}
              className="mx-4 mt-3 flex-row items-center gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
            >
              <View className="h-16 w-12 items-center justify-center rounded-xl bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                {item.thumbnailUrl ? (
                  <Image
                    source={{ uri: item.thumbnailUrl }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Film size={20} color="#71717a" />
                )}
              </View>
              <View className="flex-1">
                <Text
                  className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                  numberOfLines={2}
                >
                  {item.caption || 'Untitled Reel'}
                </Text>
                <Text className="mt-1 text-xs text-zinc-500">
                  {item.viewCount} views · {item.likeCount} likes
                </Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            reelsQuery.isLoading ? (
              <ActivityIndicator className="my-10" />
            ) : (
              <Text className="py-12 text-center text-xs text-zinc-500">No reels yet.</Text>
            )
          }
          contentContainerStyle={{ paddingBottom: 32 }}
        />
        <ProfileQrModal visible={qrOpen} onClose={() => setQrOpen(false)} profile={profile} />
      </Screen>
    );
  }

  const listData = tab === 'saved' ? savedQuery.data || [] : postsQuery.data || [];
  const listLoading = tab === 'saved' ? savedQuery.isLoading : postsQuery.isLoading;

  return (
    <Screen edges={['top']}>
      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
              void postsQuery.refetch();
            }}
          />
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            isOwnPost={item.author?.userId === profile.userId}
            onToggleLike={handleToggleLike}
            onToggleSave={handleToggleSave}
            onOpenComments={(p) => setCommentsPost(p)}
          />
        )}
        ListEmptyComponent={
          listLoading ? (
            <ActivityIndicator className="my-10" />
          ) : (
            <Text className="py-12 text-center text-xs text-zinc-500">
              {tab === 'saved' ? 'No saved posts yet.' : 'No posts published yet.'}
            </Text>
          )
        }
        contentContainerStyle={{ paddingBottom: 32 }}
      />

      <CommentsModal
        visible={Boolean(commentsPost)}
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
      />
      <ProfileQrModal visible={qrOpen} onClose={() => setQrOpen(false)} profile={profile} />
    </Screen>
  );
}
