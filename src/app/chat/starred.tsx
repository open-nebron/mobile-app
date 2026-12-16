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
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import { useAppTheme } from '@/lib/theme';
import type { StarredMessage } from '@/types/chat';

export default function StarredMessagesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette } = useAppTheme();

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
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center gap-3">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Starred Messages
        </Text>
      </View>

      {starredQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text style={{ color: palette.error }} className="text-sm text-center">
            Could not load starred messages.
          </Text>
          <Pressable
            onPress={() => void starredQuery.refetch()}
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
          keyExtractor={(item) => `${item.conversationId}-${item.messageId}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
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
                <ActivityIndicator size="small" color={palette.primary} />
              </View>
            ) : (
              <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <Star size={20} color={palette.secondary} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No starred messages
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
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
                className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-start justify-between gap-3 active:opacity-85"
              >
                <View className="flex-1 min-w-0">
                  <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Starred {timeLabel}
                  </Text>
                  <Text
                    className="text-sm leading-5 text-light-on-surface dark:text-dark-on-surface mt-1"
                    numberOfLines={3}
                  >
                    {snippet}
                  </Text>
                </View>
                <Pressable
                  onPress={() => unstarMutation.mutate(item)}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                  accessibilityLabel="Unstar message"
                >
                  <Star size={15} color={palette.secondary} fill={palette.secondary} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
