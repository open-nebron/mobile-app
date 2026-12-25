import * as React from 'react';
import {
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Heart,
  MessageSquare,
  MessageSquarePlus,
  PhoneIncoming,
  Radio,
  UserPlus,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { chatApi } from '@/lib/chat-api';
import { exploreApi } from '@/lib/explore-api';
import { notificationsApi, type NotificationItem } from '@/lib/notifications-api';
import { useAppTheme } from '@/lib/theme';
import type { Conversation } from '@/types/chat';

function ActivityIcon({ type }: { type: string }) {
  switch (type) {
    case 'core.post.liked':
      return <Heart size={16} color="#f43f5e" fill="#f43f5e" />;
    case 'core.comment.created':
      return <MessageSquare size={16} color="#60a5fa" />;
    case 'core.user.followed':
      return <UserPlus size={16} color="#34d399" />;
    case 'core.live.started':
      return <Radio size={16} color="#a78bfa" />;
    case 'voice.call.ringing':
      return <PhoneIncoming size={16} color="#22c55e" />;
    default:
      return <Bell size={16} color="#a1a1aa" />;
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette, shared } = useAppTheme();

  const followRequestsQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(30),
  });

  const dmRequestsQuery = useQuery({
    queryKey: ['chat-requests'],
    queryFn: () => chatApi.listRequests(),
  });

  const activityQuery = useQuery({
    queryKey: ['notifications-activity'],
    queryFn: () => notificationsApi.list(30),
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications-activity'] });
    },
  });

  const followRequests = followRequestsQuery.data?.data || [];
  const dmRequests = dmRequestsQuery.data || [];
  // Activity / Notifications tab excludes regular DM messages.
  const activityItems = (activityQuery.data?.notifications || []).filter(
    (n) => n.type !== 'chat.message.created'
  );
  const unreadActivityCount = activityItems.filter((n) => !n.read).length;

  const isLoading =
    followRequestsQuery.isLoading && dmRequestsQuery.isLoading && activityQuery.isLoading;
  const isRefetching =
    followRequestsQuery.isRefetching ||
    dmRequestsQuery.isRefetching ||
    activityQuery.isRefetching;

  const handleRefresh = () => {
    void followRequestsQuery.refetch();
    void dmRequestsQuery.refetch();
    void activityQuery.refetch();
  };

  const handleOpenActivity = (item: NotificationItem) => {
    if (!item.read) {
      void notificationsApi
        .markRead(item.id)
        .then(() => queryClient.invalidateQueries({ queryKey: ['notifications-activity'] }))
        .catch(() => undefined);
    }
    const data = item.data || {};
    if (typeof data.postId === 'string' && data.postId) {
      router.push(`/posts/${data.postId}` as never);
    } else if (typeof data.followerId === 'string' && data.followerId) {
      router.push(`/users/${data.followerId}` as never);
    } else if (typeof data.userId === 'string' && data.userId) {
      router.push(`/users/${data.userId}` as never);
    } else if (typeof data.streamId === 'string' && data.streamId) {
      router.push('/live' as never);
    }
  };

  type SectionItem =
    | { kind: 'follow'; data: (typeof followRequests)[number] }
    | { kind: 'dm'; data: Conversation }
    | { kind: 'activity'; data: NotificationItem };

  const sections: Array<{ title: string; data: SectionItem[] }> = [];
  if (followRequests.length > 0) {
    sections.push({
      title: `Follow Requests (${followRequests.length})`,
      data: followRequests.map((data) => ({ kind: 'follow' as const, data })),
    });
  }
  if (dmRequests.length > 0) {
    sections.push({
      title: `DM Requests (${dmRequests.length})`,
      data: dmRequests.map((data) => ({ kind: 'dm' as const, data })),
    });
  }
  if (activityItems.length > 0) {
    sections.push({
      title: 'Activity',
      data: activityItems.map((data) => ({ kind: 'activity' as const, data })),
    });
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Activity
          </Text>
        </View>

        {unreadActivityCount > 0 && (
          <Pressable
            disabled={markAllMutation.isPending}
            onPress={() => markAllMutation.mutate()}
            className="flex-row items-center gap-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-3 py-1.5 active:opacity-80"
          >
            <CheckCheck size={14} color={palette.onSurface} />
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Mark read
            </Text>
          </Pressable>
        )}
      </View>

      {isLoading ? (
        <View className="px-4 pt-2">
          <CardListSkeleton count={5} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item, idx) =>
            item.kind === 'follow'
              ? `f-${item.data.id}`
              : item.kind === 'dm'
                ? `d-${item.data.id}`
                : `a-${item.data.id || idx}`
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View className="mt-2 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                <Bell size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                You&apos;re all caught up
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Follows, DM requests, likes, comments, and live alerts appear here.
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text className="px-1 pt-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => {
            if (item.kind === 'follow') {
              const req = item.data;
              return (
                <View className="mb-2.5 rounded-2xl bg-light-surface-container-low dark:bg-[#1a1a1c] p-3.5 flex-row items-center justify-between gap-3">
                  <Pressable
                    onPress={() => router.push(`/users/${req.requester.userId}` as never)}
                    className="flex-row items-center gap-3 flex-1 min-w-0"
                  >
                    <Avatar
                      uri={req.requester.avatarUrl}
                      name={req.requester.name || req.requester.username}
                      size="md"
                    />
                    <View className="flex-1 min-w-0">
                      <Text
                        className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                        numberOfLines={1}
                      >
                        {req.requester.name || req.requester.username}
                      </Text>
                      <Text
                        className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                        numberOfLines={1}
                      >
                        @{req.requester.username} · Wants to follow you
                      </Text>
                    </View>
                  </Pressable>
                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      onPress={async () => {
                        await exploreApi.approveFollowRequest(req.id);
                        void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                      }}
                      style={{ backgroundColor: shared.storyUnviewed }}
                      className="w-9 h-9 rounded-full items-center justify-center active:opacity-85"
                    >
                      <Check size={16} color={palette.onPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        await exploreApi.declineFollowRequest(req.id);
                        void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
                      }}
                      className="w-9 h-9 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
                    >
                      <X size={16} color={palette.onSurfaceVariant} />
                    </Pressable>
                  </View>
                </View>
              );
            }

            if (item.kind === 'dm') {
              const conv = item.data;
              const title = conv.name || conv.peerProfile?.name || conv.peerProfile?.username || 'Message Request';
              return (
                <Pressable
                  onPress={() => router.push(`/chat/${conv.id}` as never)}
                  className="mb-2.5 rounded-2xl bg-light-surface-container-low dark:bg-[#1a1a1c] p-3.5 flex-row items-center justify-between gap-3 active:opacity-85"
                >
                  <View className="flex-row items-center gap-3 flex-1 min-w-0">
                    <View className="w-10 h-10 rounded-full bg-blue-500/15 items-center justify-center">
                      <MessageSquarePlus size={18} color="#60a5fa" />
                    </View>
                    <View className="flex-1 min-w-0">
                      <Text
                        className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                        numberOfLines={1}
                      >
                        {title}
                      </Text>
                      <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        Sent you a DM request
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs font-semibold text-blue-400">Review</Text>
                </Pressable>
              );
            }

            const act = item.data;
            const timeLabel = act.createdAt
              ? formatDistanceToNowStrict(new Date(act.createdAt), { addSuffix: true })
              : '';
            return (
              <Pressable
                onPress={() => handleOpenActivity(act)}
                className={`mb-2 rounded-2xl p-3.5 flex-row items-start gap-3 active:opacity-85 ${
                  act.read
                    ? 'bg-light-surface-container-low dark:bg-[#161618]'
                    : 'bg-light-surface-container dark:bg-[#1d1d22]'
                }`}
              >
                <View className="w-9 h-9 rounded-full bg-white/5 items-center justify-center shrink-0">
                  <ActivityIcon type={act.type} />
                </View>
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface flex-1"
                      numberOfLines={1}
                    >
                      {act.title}
                    </Text>
                    {timeLabel ? (
                      <Text className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {timeLabel}
                      </Text>
                    ) : null}
                  </View>
                  {act.body ? (
                    <Text
                      className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                      numberOfLines={2}
                    >
                      {act.body}
                    </Text>
                  ) : null}
                </View>
                {!act.read && (
                  <View className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                )}
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
