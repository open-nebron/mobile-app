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
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, AtSign, BadgeCheck, ChevronRight } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { chatApi } from '@/lib/chat-api';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import { useAppTheme } from '@/lib/theme';
import type { MentionItem } from '@/types/chat';

export default function MentionsScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();

  const mentionsQuery = useQuery({
    queryKey: ['chat-mentions'],
    queryFn: () => chatApi.listMentions({ limit: 40 }),
  });

  const items = mentionsQuery.data?.data || [];

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center gap-3">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Mentions
        </Text>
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
              <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <AtSign size={20} color={shared.storyUnviewed} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No mentions yet
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  When someone @mentions you in a conversation, it will show up here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => {
            const senderName = item.sender.name || item.sender.username;
            const convName =
              item.conversationPreview.name ||
              item.conversationPreview.peerName ||
              'Conversation';
            const timeLabel = item.createdAt
              ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
              : '';
            return (
              <Pressable
                onPress={() =>
                  router.push(
                    `/chat/${item.conversationId}?messageId=${item.messageId}` as never
                  )
                }
                className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-start justify-between gap-3 active:opacity-85"
              >
                <View className="flex-row items-start gap-3 flex-1 min-w-0">
                  <Avatar uri={item.sender.avatarUrl} name={senderName} size="md" />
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
                        className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        numberOfLines={1}
                      >
                        in {convName}
                        {timeLabel ? ` · ${timeLabel}` : ''}
                      </Text>
                    </View>
                    <Text
                      className="text-sm leading-5 text-light-on-surface dark:text-dark-on-surface mt-1"
                      numberOfLines={2}
                    >
                      {stripChatMarkdown(item.body)}
                    </Text>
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
