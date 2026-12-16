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
import { FeedSkeletonList, ProfileSkeleton } from '@/components/ui/Skeleton';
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
import { buildReelRoute } from '@/lib/reels-utils';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';
import { useProfile } from '@/hooks/useProfile';
import type { Post, ReelItem } from '@/types';

type ProfileTab = 'posts' | 'reels' | 'likes' | 'about';

export default function OwnProfileScreen() {
  const { palette, shared } = useAppTheme();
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
      <Screen>
        <ProfileSkeleton />
      </Screen>
    );
  }

  const creatorEligible = isCreatorStudioEligible(profile);
  const reels: ReelItem[] = reelsQuery.data?.items || [];

  const header = (
    <View className="bg-light-surface dark:bg-dark-surface">
      {/* Top App Bar */}
      <View className="flex-row items-center justify-between px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full items-center justify-center"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={19} color={palette.onSurface} />
          </Pressable>
          <View className="flex-row items-center gap-1 flex-1 min-w-0">
            <Text
              className="text-base font-bold text-light-on-surface dark:text-dark-on-surface shrink"
              numberOfLines={1}
            >
              @{profile.username}
            </Text>
            {profile.verified ? <BadgeCheck size={15} color={shared.infoBlue} /> : null}
            {profile.isPrivate ? <Lock size={13} color={palette.onSurfaceVariant} /> : null}
          </View>
        </View>

        <View className="flex-row items-center gap-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-full p-1">
          <Pressable
            onPress={() => router.push('/saved' as never)}
            className="w-8 h-8 items-center justify-center rounded-full active:opacity-75"
            accessibilityLabel="Saved posts"
          >
            <Bookmark size={16} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setQrOpen(true)}
            className="w-8 h-8 items-center justify-center rounded-full active:opacity-75"
            accessibilityLabel="Profile QR code"
          >
            <QrCode size={17} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings' as never)}
            className="w-8 h-8 items-center justify-center rounded-full active:opacity-75"
            accessibilityLabel="Settings"
          >
            <Settings size={17} color={palette.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>

      <ProfileHeaderCard
        profile={profile}
        isOwnProfile
        creatorEligible={creatorEligible}
        fallbackPostCount={postsQuery.data?.length || 0}
        onSelectTab={(t) => setTab(t)}
        onSelectLikes={() => setTab('likes')}
      />

      {/* Segmented Pill Tabs: POSTS | REELS | LIKES | ABOUT */}
      <View className="mx-4 mt-3 mb-2 flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
        {(['posts', 'reels', 'likes', 'about'] as ProfileTab[]).map((key) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              className={`flex-1 py-1.5 rounded-full items-center ${
                active ? 'bg-light-primary dark:bg-dark-primary' : ''
              }`}
            >
              <Text
                className={`text-xs font-semibold uppercase tracking-wide ${
                  active
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {key}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Inline Quick Composer */}
      {tab === 'posts' ? (
        <Pressable
          onPress={() => setCreateOpen(true)}
          className="mx-4 mb-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 flex-row items-center justify-between gap-2.5 active:opacity-85"
        >
          <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
            <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="sm" />
            <Text
              className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
              numberOfLines={1}
            >
              Share something with your followers...
            </Text>
          </View>
          <ImagePlus size={18} color={shared.storyUnviewed} />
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
              onPressReel={(reel) => router.push(buildReelRoute(reel.id, profile.userId) as never)}
            />
          ) : tab === 'about' ? (
            <ProfileAboutSection profile={profile} isOwnProfile />
          ) : listLoading ? (
            <FeedSkeletonList count={2} />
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
