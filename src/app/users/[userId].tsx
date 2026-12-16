import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Bot,
  Lock,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldBan,
  Terminal,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { FeedSkeletonList, ProfileSkeleton } from '@/components/ui/Skeleton';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { PostCard } from '@/components/feed/PostCard';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { ProfileQrModal } from '@/components/profile/ProfileQrModal';
import { ProfileHeaderCard } from '@/components/profile/ProfileHeaderCard';
import {
  ProfileAboutSection,
  ProfileReelsGrid,
} from '@/components/profile/ProfileContentSections';
import {
  decodeBotIntents,
  getPublicBotProfile,
  installBotInSpace,
  listBotCommandsByBot,
} from '@/lib/bot-interactions-api';
import { chatApi } from '@/lib/chat-api';
import { profileApi } from '@/lib/profile-api';
import { reelsApi } from '@/lib/reels-api';
import { buildReelRoute } from '@/lib/reels-utils';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import { useProfile } from '@/hooks/useProfile';
import type { Post, ReelItem } from '@/types';

type PeerProfileTab = 'posts' | 'reels' | 'about';

export default function UserProfileScreen() {
  const { palette, shared } = useAppTheme();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: me } = useProfile();

  const [tab, setTab] = React.useState<PeerProfileTab>('posts');
  const [qrOpen, setQrOpen] = React.useState(false);
  const [confirmBlock, setConfirmBlock] = React.useState(false);
  const [commentsPost, setCommentsPost] = React.useState<Post | null>(null);
  const [addSpaceOpen, setAddSpaceOpen] = React.useState(false);

  React.useEffect(() => {
    if (me?.userId && userId && me.userId === userId) {
      router.replace('/profile' as never);
    }
  }, [me?.userId, userId, router]);

  const userQuery = useQuery({
    queryKey: ['user', userId],
    queryFn: () => profileApi.getUserById(userId!),
    enabled: Boolean(userId),
    retry: false,
  });

  const botQuery = useQuery({
    queryKey: ['bot-profile', userId],
    queryFn: () => getPublicBotProfile(userId!),
    enabled: Boolean(userId && userQuery.isError),
    retry: false,
  });

  const botProfile = botQuery.data;

  const botCommandsQuery = useQuery({
    queryKey: ['bot-commands', userId],
    queryFn: () => listBotCommandsByBot(userId!),
    enabled: Boolean(botProfile?.id),
  });

  const mySpacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
    enabled: addSpaceOpen,
  });

  const installBotMutation = useMutation({
    mutationFn: (spaceId: string) => installBotInSpace(botProfile!.id, spaceId),
    onSuccess: (res) => {
      setAddSpaceOpen(false);
      showToast(
        'Bot installed',
        res?.spaceEncryptionEnabled
          ? 'Installed. Note: E2E encryption is enabled there so the bot cannot read content.'
          : `${botProfile?.name || 'Bot'} added to Space!`,
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Install failed', err.message || 'Only Space admins can add bots.', 'error');
    },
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

  if (botProfile) {
    const intents = decodeBotIntents(botProfile.flags || 0);
    const commands = botCommandsQuery.data || [];

    return (
      <Screen edges={['top', 'bottom']}>
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <View className="flex-row items-center gap-2.5 flex-1">
            <Pressable onPress={() => router.back()} className="p-1">
              <ArrowLeft size={20} color="#71717a" />
            </Pressable>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100 shrink" numberOfLines={1}>
              {botProfile.name}
            </Text>
            {botProfile.isVerified ? <BadgeCheck size={15} color="#3b82f6" /> : null}
            <View className="rounded bg-indigo-600 px-1.5 py-0.5">
              <Text className="text-[10px] font-bold text-white uppercase">BOT</Text>
            </View>
          </View>
        </View>

        <ScrollView className="flex-1 bg-zinc-50 dark:bg-zinc-950" contentContainerStyle={{ padding: 16, gap: 16 }}>
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-3">
            <View className="flex-row items-center gap-3.5">
              <Avatar uri={botProfile.avatarUrl} name={botProfile.name} size="lg" />
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                    {botProfile.name}
                  </Text>
                  <View className="flex-row items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5">
                    <Bot size={11} color="#ffffff" />
                    <Text className="text-[10px] font-bold text-white uppercase">BOT</Text>
                  </View>
                </View>
                <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
                  App ID: {botProfile.id}
                </Text>
              </View>
            </View>

            <Text className="text-sm text-zinc-700 dark:text-zinc-300 leading-5">
              {botProfile.description?.trim() || 'Nebron Bot & Interactive App'}
            </Text>

            <Button
              title="Add Bot to Space"
              onPress={() => setAddSpaceOpen(true)}
            />
          </View>

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2.5">
            <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Slash Commands ({commands.length})
            </Text>
            {botCommandsQuery.isLoading ? (
              <ActivityIndicator size="small" color="#71717a" />
            ) : commands.length === 0 ? (
              <Text className="text-xs text-zinc-500">No slash commands registered yet.</Text>
            ) : (
              <View className="gap-2">
                {commands.map((cmd) => (
                  <View
                    key={cmd.id || cmd.name}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3"
                  >
                    <View className="flex-row items-center gap-1.5">
                      <Terminal size={13} color="#6366f1" />
                      <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        /{cmd.name}
                      </Text>
                    </View>
                    <Text className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {cmd.description}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2.5">
            <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Gateway Intents
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {intents.length === 0 ? (
                <Text className="text-xs text-zinc-500">Default intents</Text>
              ) : (
                intents.map((label) => (
                  <View
                    key={label}
                    className="rounded-full bg-indigo-500/10 border border-indigo-500/20 px-3 py-1"
                  >
                    <Text className="text-[11px] font-medium text-indigo-400">{label}</Text>
                  </View>
                ))
              )}
            </View>
          </View>

          <View className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex-row items-start gap-2.5">
            <ShieldAlert size={16} color="#f59e0b" />
            <Text className="flex-1 text-xs text-amber-200 leading-5">
              E2E Privacy Rule: Bots cannot read encrypted ciphertext in E2E-enabled channels or DMs.
            </Text>
          </View>
        </ScrollView>

        <Modal
          visible={addSpaceOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setAddSpaceOpen(false)}
        >
          <View className="flex-1 justify-end bg-black/60">
            <View className="max-h-[75%] rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8">
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Add {botProfile.name} to Space
                </Text>
                <Pressable onPress={() => setAddSpaceOpen(false)} className="p-1">
                  <X size={20} color="#71717a" />
                </Pressable>
              </View>
              {mySpacesQuery.isLoading ? (
                <ActivityIndicator className="my-8" />
              ) : (
                <ScrollView className="max-h-96" contentContainerClassName="gap-2">
                  {(mySpacesQuery.data || []).map((sp) => (
                    <Pressable
                      key={sp.id}
                      disabled={installBotMutation.isPending}
                      onPress={() => installBotMutation.mutate(sp.id)}
                      className="flex-row items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3"
                    >
                      <SpaceIconBadge space={sp} size="sm" />
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                          {sp.name}
                        </Text>
                        <Text className="text-[11px] text-zinc-500">
                          {sp.encryptionEnabled ? 'E2E enabled (metadata only)' : `${sp.memberCount} members`}
                        </Text>
                      </View>
                      <Plus size={16} color="#6366f1" />
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      </Screen>
    );
  }

  if (userQuery.isLoading || (userQuery.isError && botQuery.isLoading) || !user) {
    return (
      <Screen className="items-center justify-center">
        {userQuery.isError && botQuery.isError ? (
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
    <View className="bg-light-surface dark:bg-dark-surface">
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
              @{user.username}
            </Text>
            {user.verified ? <BadgeCheck size={15} color={shared.infoBlue} /> : null}
            {user.isPrivate ? <Lock size={13} color={palette.onSurfaceVariant} /> : null}
          </View>
        </View>
        <View className="flex-row items-center gap-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-full p-1">
          <Pressable
            onPress={() => setQrOpen(true)}
            className="w-8 h-8 items-center justify-center rounded-full active:opacity-75"
            accessibilityLabel="Profile QR code"
          >
            <QrCode size={17} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setConfirmBlock(true)}
            className="w-8 h-8 items-center justify-center rounded-full active:opacity-75"
            accessibilityLabel="Block user"
          >
            <ShieldBan size={17} color={palette.error} />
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
        <View className="mx-4 mt-3 mb-2 flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
          {(['posts', 'reels', 'about'] as PeerProfileTab[]).map((key) => {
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
      ) : null}
    </View>
  );

  if (lockedPrivate) {
    return (
      <Screen edges={['top']} className="bg-light-surface dark:bg-dark-surface">
        {header}
        <View className="mx-4 mt-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2.5">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-light-surface-container dark:bg-dark-surface-container">
            <Lock size={22} color={palette.onSurfaceVariant} />
          </View>
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
            This account is private
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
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
