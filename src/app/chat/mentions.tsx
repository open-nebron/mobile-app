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
import { ArrowLeft, AtSign, BadgeCheck } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { chatApi } from '@/lib/chat-api';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import type { MentionItem } from '@/types/chat';

export default function MentionsScreen() {
  const router = useRouter();

  const mentionsQuery = useQuery({
    queryKey: ['chat-mentions'],
    queryFn: () => chatApi.listMentions({ limit: 40 }),
  });

  const items = mentionsQuery.data?.data || [];

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="h-14 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-2.5">
        <Pressable onPress={() => router.back()} className="p-1.5">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <AtSign size={18} color="#3b82f6" />
        <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          Mentions
        </Text>
      </View>

      {mentionsQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text className="text-sm text-red-500 text-center">
            Could not load mentions.
          </Text>
          <Button title="Retry" size="sm" onPress={() => mentionsQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item: MentionItem) => `${item.conversationId}-${item.messageId}`}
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
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : (
              <View className="py-20 px-6 items-center gap-2">
                <AtSign size={32} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No mentions yet
                </Text>
                <Text className="text-xs text-zinc-500 text-center">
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
                className="flex-row items-start gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 active:bg-zinc-100 dark:active:bg-zinc-900"
              >
                <Avatar uri={item.sender.avatarUrl} name={senderName} size="md" />
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-row items-center gap-1 flex-1 min-w-0">
                      <Text
                        className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                        numberOfLines={1}
                      >
                        {senderName}
                      </Text>
                      {item.sender.verified && <BadgeCheck size={13} color="#3b82f6" />}
                      <Text className="text-xs text-zinc-500" numberOfLines={1}>
                        in {convName}
                      </Text>
                    </View>
                    {Boolean(timeLabel) && (
                      <Text className="text-[11px] text-zinc-500">{timeLabel}</Text>
                    )}
                  </View>
                  <Text className="text-xs text-zinc-600 dark:text-zinc-300 mt-1" numberOfLines={2}>
                    {stripChatMarkdown(item.body)}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
