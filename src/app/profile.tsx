import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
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
  Bookmark,
  ImagePlus,
  Lock,
  QrCode,
  Settings,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { CreatePostModal } from '@/components/feed/CreatePostModal';
import { ProfileQrModal } from '@/components/profile/ProfileQrModal';
import { ProfileHeaderCard } from '@/components/profile/ProfileHeaderCard';
import {
  ProfileAboutSection,
  ProfileReelsGrid,
} from '@/components/profile/ProfileContentSections';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Post, ReelItem } from '@/types';

type ProfileTab = 'posts' | 'reels' | 'likes' | 'about';

export default function OwnProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile, isLoading, isRefetching, refetch } = useProfile();

  const [tab, setTab] = React.useState<ProfileTab>('posts');
  const [qrOpen, setQrOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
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

  const likesQuery = useQuery({
    queryKey: ['my-liked-posts'],
    queryFn: () => socialApi.getMyLikedPosts({ limit: 30 }),
    enabled: Boolean(profile?.userId && tab === 'likes'),
  });

  const handleToggleLike = async (post: Post) => {
    try {
      if (post.likedByViewer) await socialApi.unlikePost(post.id);
      else await socialApi.likePost(post.id);
      void queryClient.invalidateQueries({ queryKey: ['user-posts', profile?.userId] });
      void queryClient.invalidateQueries({ queryKey: ['my-liked-posts'] });
    } catch {
      // Ignore transient errors
    }
  };

  const handleToggleSave = async (post: Post) => {
    try {
      if (post.savedByViewer) await socialApi.unsavePost(post.id);
      else await socialApi.savePost(post.id);
      void queryClient.invalidateQueries({ queryKey: ['user-posts', profile?.userId] });
      void queryClient.invalidateQueries({ queryKey: ['my-liked-posts'] });
      void queryClient.invalidateQueries({ queryKey: ['saved-posts'] });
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
  const reels: ReelItem[] = reelsQuery.data?.items || [];

  const header = (
    <View>
      {/* Top App Bar */}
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
            onPress={() => router.push('/saved' as never)}
            className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
            accessibilityLabel="Saved items"
          >
            <Bookmark size={17} color="#71717a" />
          </Pressable>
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

      <ProfileHeaderCard
        profile={profile}
        isOwnProfile
        creatorEligible={creatorEligible}
        fallbackPostCount={postsQuery.data?.length || 0}
        onSelectTab={(t) => setTab(t)}
      />

      {/* Web-Parity Profile Tabs: Posts | Reels | Likes | About */}
      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {(['posts', 'reels', 'likes', 'about'] as ProfileTab[]).map((key) => {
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

      {/* Inline Post Composer on own Posts tab (matching Web ProfileTabs) */}
      {tab === 'posts' ? (
        <Pressable
          onPress={() => setCreateOpen(true)}
          className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
        >
          <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="sm" />
          <View className="flex-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-4 py-2 border border-zinc-200 dark:border-zinc-800">
            <Text className="text-xs text-zinc-500">Share something with your followers...</Text>
          </View>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900">
            <ImagePlus size={15} color="#71717a" />
          </View>
        </Pressable>
      ) : null}
    </View>
  );

  const listData: Post[] =
    tab === 'posts'
      ? postsQuery.data || []
      : tab === 'likes'
        ? likesQuery.data || []
        : [];
  const listLoading =
    tab === 'posts'
      ? postsQuery.isLoading
      : tab === 'likes'
        ? likesQuery.isLoading
        : false;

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
              void queryClient.invalidateQueries({ queryKey: ['user-stats', 'me'] });
              if (tab === 'reels') void reelsQuery.refetch();
              if (tab === 'likes') void likesQuery.refetch();
            }}
          />
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            isOwnPost={item.author?.userId === profile.userId}
            onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
            onToggleLike={handleToggleLike}
            onToggleSave={handleToggleSave}
            onOpenComments={(p) => setCommentsPost(p)}
            onDeletePost={async (postId) => {
              await socialApi.deletePost(postId);
              void queryClient.invalidateQueries({ queryKey: ['user-posts', profile.userId] });
              void queryClient.invalidateQueries({ queryKey: ['feed'] });
            }}
          />
        )}
        ListEmptyComponent={
          tab === 'reels' ? (
            <ProfileReelsGrid
              reels={reels}
              isLoading={reelsQuery.isLoading}
              onPressReel={() => router.push('/(tabs)/reels' as never)}
            />
          ) : tab === 'about' ? (
            <ProfileAboutSection profile={profile} isOwnProfile />
          ) : listLoading ? (
            <ActivityIndicator className="my-10" />
          ) : (
            <Text className="py-12 text-center text-xs text-zinc-500">
              {tab === 'likes' ? 'No liked posts yet.' : 'No posts published yet.'}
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
      <CreatePostModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ['user-posts', profile.userId] });
          void queryClient.invalidateQueries({ queryKey: ['feed'] });
          void queryClient.invalidateQueries({ queryKey: ['user-stats', 'me'] });
        }}
      />
    </Screen>
  );
}
