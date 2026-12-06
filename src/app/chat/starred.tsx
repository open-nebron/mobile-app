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
import { ArrowLeft, Star } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import type { StarredMessage } from '@/types/chat';

export default function StarredMessagesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const starredQuery = useQuery({
    queryKey: ['chat-starred'],
    queryFn: () => chatApi.listStarred({ limit: 50 }),
  });

  const unstarMutation = useMutation({
    mutationFn: (item: StarredMessage) =>
      chatApi.unstarMessage(item.conversationId, item.messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
      showToast('Removed from starred');
    },
    onError: (err: Error) => {
      showToast('Action failed', err.message || 'Could not unstar', 'error');
    },
  });

  const items = starredQuery.data?.data || [];

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="h-14 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-2.5">
        <Pressable onPress={() => router.back()} className="p-1.5">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Star size={18} color="#f59e0b" />
        <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          Starred Messages
        </Text>
      </View>

      {starredQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text className="text-sm text-red-500 text-center">
            Could not load starred messages.
          </Text>
          <Button title="Retry" size="sm" onPress={() => starredQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => `${item.conversationId}-${item.messageId}`}
          refreshControl={
            <RefreshControl
              refreshing={starredQuery.isRefetching}
              onRefresh={() => {
                void starredQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            starredQuery.isLoading ? (
              <View className="py-16 items-center">
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : (
              <View className="py-20 px-6 items-center gap-2">
                <Star size={32} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No starred messages
                </Text>
                <Text className="text-xs text-zinc-500 text-center">
                  Long-press any message in a chat and choose Star to save it here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => {
            const msg = item.message;
            const snippet = msg
              ? msg.deleted
                ? 'Message deleted'
                : msg.encrypted && !msg.body
                  ? 'Encrypted message'
                  : stripChatMarkdown(msg.body) || '(message)'
              : '(message unavailable)';
            const timeLabel = item.starredAt
              ? formatDistanceToNowStrict(new Date(item.starredAt), { addSuffix: true })
              : '';
            return (
              <Pressable
                onPress={() =>
                  router.push(
                    `/chat/${item.conversationId}?messageId=${item.messageId}` as never
                  )
                }
                className="flex-row items-center justify-between gap-3 px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 active:bg-zinc-100 dark:active:bg-zinc-900"
              >
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                    numberOfLines={2}
                  >
                    {snippet}
                  </Text>
                  <Text className="text-[11px] text-zinc-500 mt-1">
                    Starred {timeLabel}
                  </Text>
                </View>
                <Pressable
                  onPress={() => unstarMutation.mutate(item)}
                  className="p-2"
                  accessibilityLabel="Unstar message"
                >
                  <Star size={16} color="#f59e0b" fill="#f59e0b" />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
