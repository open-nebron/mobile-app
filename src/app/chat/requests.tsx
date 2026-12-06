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
import { ArrowLeft, Inbox } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { chatApi } from '@/lib/chat-api';
import { formatConversationSnippet } from '@/lib/chat-markdown';
import { useConversationDisplay } from '@/hooks/useUser';
import type { Conversation } from '@/types/chat';

function RequestRow({
  request,
  onPress,
}: {
  request: Conversation;
  onPress: () => void;
}) {
  const { title, avatarUrl, peer } = useConversationDisplay(request);
  const timeLabel =
    request.lastMessageAt || request.createdAt
      ? formatDistanceToNowStrict(new Date(request.lastMessageAt || request.createdAt!), {
          addSuffix: true,
        })
      : '';
  const snippet = request.lastMessage
    ? formatConversationSnippet(request)
    : 'Sent you a message request';

  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 active:bg-zinc-100 dark:active:bg-zinc-900"
    >
      <Avatar uri={avatarUrl} name={title} size="md" />
      <View className="flex-1 min-w-0">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
            <Text
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
              numberOfLines={1}
            >
              {title}
            </Text>
            {peer?.username && (
              <Text className="text-xs text-zinc-500" numberOfLines={1}>
                @{peer.username}
              </Text>
            )}
          </View>
          {Boolean(timeLabel) && (
            <Text className="text-[11px] text-zinc-500">{timeLabel}</Text>
          )}
        </View>
        <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
          {snippet}
        </Text>
      </View>
    </Pressable>
  );
}

export default function MessageRequestsScreen() {
  const router = useRouter();
  const requestsQuery = useQuery({
    queryKey: ['conversations', 'requests'],
    queryFn: () => chatApi.listRequests(),
  });

  const requests = requestsQuery.data || [];

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="h-14 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-2.5">
        <Pressable onPress={() => router.back()} className="p-1.5">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Message requests
          </Text>
          <Text className="text-[11px] text-zinc-500">
            People outside your contacts who want to chat
          </Text>
        </View>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(r) => r.id}
        refreshControl={
          <RefreshControl
            refreshing={requestsQuery.isRefetching}
            onRefresh={() => {
              void requestsQuery.refetch();
            }}
          />
        }
        ListEmptyComponent={
          requestsQuery.isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <View className="py-20 px-6 items-center gap-3">
              <Inbox size={32} color="#71717a" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No message requests
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Pending requests from people you don&apos;t follow will appear here.
              </Text>
              <Button title="Back to messages" size="sm" variant="outline" onPress={() => router.back()} />
            </View>
          )
        }
        renderItem={({ item }) => (
          <RequestRow
            request={item}
            onPress={() => router.push(`/chat/${item.id}` as never)}
          />
        )}
      />
    </Screen>
  );
}
