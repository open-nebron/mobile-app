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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, AtSign, BadgeCheck, CheckCheck, ChevronRight, Hash } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { chatApi } from '@/lib/chat-api';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import { useAppTheme } from '@/lib/theme';
import type { MentionItem } from '@/types/chat';

export default function MentionsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette, shared } = useAppTheme();

  const mentionsQuery = useQuery({
    queryKey: ['chat-mentions'],
    queryFn: () => chatApi.listMentions({ limit: 40 }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => chatApi.markMentionsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat-mentions'] });
      void queryClient.invalidateQueries({ queryKey: ['spaces'] });
    },
  });

  const items = mentionsQuery.data?.data || [];
  const unreadCount =
    typeof mentionsQuery.data?.unreadCount === 'number'
      ? mentionsQuery.data.unreadCount
      : items.filter((m) => !m.isRead).length;

  const handleOpenMention = (item: MentionItem) => {
    if (!item.isRead) {
      void chatApi
        .markMentionsRead({
          conversationId: item.conversationId,
          messageId: item.messageId,
        })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ['chat-mentions'] });
        })
        .catch(() => undefined);
    }
    if (item.spaceId && (item.channelId || item.conversationId)) {
      router.push(
        `/spaces/${item.spaceId}/channels/${item.channelId || item.conversationId}?messageId=${item.messageId}` as never
      );
      return;
    }
    router.push(`/chat/${item.conversationId}?messageId=${item.messageId}` as never);
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <View>
            <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Space Mentions
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </Text>
          </View>
        </View>

        {unreadCount > 0 && (
          <Pressable
            disabled={markAllMutation.isPending}
            onPress={() => markAllMutation.mutate()}
            className="flex-row items-center gap-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-3 py-1.5 active:opacity-80"
          >
            <CheckCheck size={14} color={palette.onSurface} />
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              {markAllMutation.isPending ? 'Clearing…' : 'Mark read'}
            </Text>
          </Pressable>
        )}
      </View>

      {mentionsQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text style={{ color: palette.error }} className="text-sm text-center">
            Could not load mentions.
          </Text>
          <Pressable
            onPress={() => void mentionsQuery.refetch()}
            className="px-4 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high active:opacity-80"
          >
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Retry
            </Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item: MentionItem) => `${item.conversationId}-${item.messageId}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={mentionsQuery.isRefetching}
              onRefresh={() => {
                void mentionsQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            mentionsQuery.isLoading ? (
              <View className="py-16 items-center">
                <ActivityIndicator size="small" color={palette.primary} />
              </View>
            ) : (
              <View className="mt-2 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <AtSign size={20} color={shared.storyUnviewed} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No Space mentions yet
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  When someone @mentions you or tags @everyone in a Space, it shows up here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => {
            const senderName = item.sender.name || item.sender.username;
            const channelName = (item.conversationPreview.name || 'channel').replace(/^#/, '');
            const timeLabel = item.createdAt
              ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
              : '';
            const unread = !item.isRead;
            return (
              <Pressable
                onPress={() => handleOpenMention(item)}
                className={`rounded-2xl p-3.5 flex-row items-start justify-between gap-3 active:opacity-85 ${
                  unread
                    ? 'bg-light-surface-container dark:bg-[#1d1d22] border border-indigo-500/35'
                    : 'bg-light-surface-container-low dark:bg-[#161618]'
                }`}
              >
                <View className="flex-row items-start gap-3 flex-1 min-w-0">
                  <View className="relative">
                    <Avatar uri={item.sender.avatarUrl} name={senderName} size="md" />
                    {unread && (
                      <View className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-indigo-500 border border-[#1d1d22]" />
                    )}
                  </View>
                  <View className="flex-1 min-w-0">
                    <View className="flex-row items-center gap-1.5 flex-wrap">
                      <Text
                        className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                        numberOfLines={1}
                      >
                        {senderName}
                      </Text>
                      {item.sender.verified && <BadgeCheck size={14} color={shared.infoBlue} />}
                      <Text
                        className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        numberOfLines={1}
                      >
                        {timeLabel}
                      </Text>
                    </View>
                    <Text
                      className="text-sm leading-5 text-light-on-surface dark:text-dark-on-surface mt-1"
                      numberOfLines={2}
                    >
                      {stripChatMarkdown(item.body)}
                    </Text>
                    <View className="flex-row items-center gap-1 mt-1.5">
                      <Hash size={12} color={palette.onSurfaceVariant} />
                      <Text className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {channelName}
                      </Text>
                    </View>
                  </View>
                </View>
                <ChevronRight
                  size={16}
                  color={palette.onSurfaceVariant}
                  style={{ marginTop: 2 }}
                />
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
