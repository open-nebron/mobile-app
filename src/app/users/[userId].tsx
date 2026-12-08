import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Lock,
  QrCode,
  ShieldBan,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { FeedSkeletonList, ProfileSkeleton } from '@/components/ui/Skeleton';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { ProfileQrModal } from '@/components/profile/ProfileQrModal';
import { ProfileHeaderCard } from '@/components/profile/ProfileHeaderCard';
import {
  ProfileAboutSection,
  ProfileReelsGrid,
} from '@/components/profile/ProfileContentSections';
import { chatApi } from '@/lib/chat-api';
import { profileApi } from '@/lib/profile-api';
import { reelsApi } from '@/lib/reels-api';
import { buildReelRoute } from '@/lib/reels-utils';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Post, ReelItem } from '@/types';

type PeerProfileTab = 'posts' | 'reels' | 'about';

export default function UserProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: me } = useProfile();

  const [tab, setTab] = React.useState<PeerProfileTab>('posts');
  const [qrOpen, setQrOpen] = React.useState(false);
  const [confirmBlock, setConfirmBlock] = React.useState(false);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);

  React.useEffect(() => {
    if (me?.userId && userId && me.userId === userId) {
      router.replace('/profile' as never);
    }
  }, [me?.userId, userId, router]);

  const userQuery = useQuery({
    queryKey: ['user', userId],
    queryFn: () => profileApi.getUserById(userId!),
    enabled: Boolean(userId),
  });

  const user = userQuery.data;
  const lockedPrivate = Boolean(user?.isPrivate && !user?.isFollowedByViewer);

  const postsQuery = useQuery({
    queryKey: ['user-posts', userId],
    queryFn: () => socialApi.getUserPosts(userId!, 30),
    enabled: Boolean(userId && user && !lockedPrivate),
  });

  const reelsQuery = useQuery({
    queryKey: ['user-reels', userId],
    queryFn: () => reelsApi.getUserReels(userId!, 20),
    enabled: Boolean(userId && user && !lockedPrivate && tab === 'reels'),
  });

  const followMutation = useMutation({
    mutationFn: async () => {
      if (!user) return;
      if (user.isFollowedByViewer) {
        await socialApi.unfollowUser(user.userId);
      } else {
        await socialApi.followUser(user.userId, 'profile');
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user', userId] });
      void queryClient.invalidateQueries({ queryKey: ['user-stats', userId] });
    },
    onError: (err: Error) => {
      showToast('Action failed', err.message || 'Could not update follow state.', 'error');
    },
  });

  const messageMutation = useMutation({
    mutationFn: () => chatApi.createDirect(userId!),
    onSuccess: (res) => {
      if (res.conversationId) {
        router.push(`/chat/${res.conversationId}` as never);
      }
    },
    onError: (err: Error) => {
      showToast('Cannot message user', err.message || 'Message request restricted.', 'error');
    },
  });

  if (userQuery.isLoading || !user) {
    return (
      <Screen className="items-center justify-center">
        {userQuery.isError ? (
          <View className="items-center px-6">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Profile unavailable
            </Text>
            <Button title="Go Back" className="mt-4" onPress={() => router.back()} />
          </View>
        ) : (
          <ProfileSkeleton />
        )}
      </Screen>
    );
  }

  const followLabel = user.isFollowedByViewer
    ? 'Following'
    : user.hasPendingRequest
      ? 'Requested'
      : 'Follow';

  const header = (
    <View>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-2">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View className="flex-row items-center gap-1">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              @{user.username}
            </Text>
            {user.verified ? <BadgeCheck size={15} color="#3b82f6" /> : null}
            {user.isPrivate ? <Lock size={13} color="#71717a" /> : null}
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => setQrOpen(true)}
            className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
          >
            <QrCode size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setConfirmBlock(true)}
            className="h-9 w-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
          >
            <ShieldBan size={17} color="#ef4444" />
          </Pressable>
        </View>
      </View>

      <ProfileHeaderCard
        profile={user}
        isOwnProfile={false}
        fallbackPostCount={postsQuery.data?.length || 0}
        followLabel={followLabel}
        followDisabled={followMutation.isPending}
        isFollowing={Boolean(user.isFollowedByViewer)}
        hasPendingRequest={Boolean(user.hasPendingRequest)}
        messageDisabled={messageMutation.isPending}
        onPressFollow={() => followMutation.mutate()}
        onPressMessage={() => messageMutation.mutate()}
        onSelectTab={(t) => setTab(t)}
      />

      {!lockedPrivate ? (
        <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {(['posts', 'reels', 'about'] as PeerProfileTab[]).map((key) => {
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
      ) : null}
    </View>
  );

  if (lockedPrivate) {
    return (
      <Screen edges={['top']}>
        {header}
        <View className="flex-1 items-center justify-center px-8">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-zinc-200 dark:bg-zinc-800 mb-3">
            <Lock size={24} color="#71717a" />
          </View>
          <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            This account is private
          </Text>
          <Text className="mt-1 text-xs text-zinc-500 text-center">
            Follow @{user.username} to see their posts and reels.
          </Text>
        </View>
        <ProfileQrModal visible={qrOpen} onClose={() => setQrOpen(false)} profile={user} />
      </Screen>
    );
  }

  const reels: ReelItem[] = reelsQuery.data?.items || [];
  const listData: Post[] = tab === 'posts' ? postsQuery.data || [] : [];

  return (
    <Screen edges={['top']}>
      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={userQuery.isRefetching}
            onRefresh={() => {
              void userQuery.refetch();
              void postsQuery.refetch();
              void queryClient.invalidateQueries({ queryKey: ['user-stats', userId] });
              if (tab === 'reels') void reelsQuery.refetch();
            }}
          />
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onToggleLike={async (p) => {
              if (p.likedByViewer) await socialApi.unlikePost(p.id);
              else await socialApi.likePost(p.id);
              void queryClient.invalidateQueries({ queryKey: ['user-posts', userId] });
            }}
            onToggleSave={async (p) => {
              if (p.savedByViewer) await socialApi.unsavePost(p.id);
              else await socialApi.savePost(p.id);
              void queryClient.invalidateQueries({ queryKey: ['user-posts', userId] });
            }}
            onOpenComments={(p) => setCommentsPost(p)}
          />
        )}
        ListEmptyComponent={
          tab === 'reels' ? (
            <ProfileReelsGrid
              reels={reels}
              isLoading={reelsQuery.isLoading}
              onPressReel={(reel) => router.push(buildReelRoute(reel.id, userId) as never)}
            />
          ) : tab === 'about' ? (
            <ProfileAboutSection profile={user} isOwnProfile={false} />
          ) : postsQuery.isLoading ? (
            <FeedSkeletonList count={2} />
          ) : (
            <Text className="py-12 text-center text-xs text-zinc-500">No posts yet.</Text>
          )
        }
        contentContainerStyle={{ paddingBottom: 32 }}
      />

      <CommentsModal
        visible={Boolean(commentsPost)}
        post={commentsPost}
        onClose={() => setCommentsPost(null)}
      />
      <ProfileQrModal visible={qrOpen} onClose={() => setQrOpen(false)} profile={user} />
      <ConfirmModal
        visible={confirmBlock}
        title="Block User"
        message={`Block @${user.username}? You will no longer see their posts or messages.`}
        confirmLabel="Block"
        destructive
        onConfirm={async () => {
          try {
            await profileApi.blockUser(user.userId);
            void queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
            void queryClient.invalidateQueries({ queryKey: ['feed'] });
            void queryClient.invalidateQueries({ queryKey: ['explore'] });
            void queryClient.invalidateQueries({ queryKey: ['user', user.userId] });
            showToast('User Blocked', `@${user.username} was blocked.`, 'success');
            router.back();
          } catch (err) {
            showToast(
              'Block Failed',
              err instanceof Error ? err.message : 'Could not block user.',
              'error'
            );
          }
        }}
        onClose={() => setConfirmBlock(false)}
      />
    </Screen>
  );
}
