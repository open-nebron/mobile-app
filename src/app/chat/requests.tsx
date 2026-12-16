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
import { ArrowLeft, Inbox } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { formatConversationSnippet } from '@/lib/chat-markdown';
import { useConversationDisplay } from '@/hooks/useUser';
import { useAppTheme } from '@/lib/theme';
import type { Conversation } from '@/types/chat';

function RequestRow({
  request,
  onPress,
  onAccept,
  onDelete,
  busy,
}: {
  request: Conversation;
  onPress: () => void;
  onAccept: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const { palette, shared } = useAppTheme();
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
    <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-3">
      <Pressable onPress={onPress} className="flex-row items-center gap-3 active:opacity-80">
        <Avatar uri={avatarUrl} name={title} size="md" />
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
              <Text
                className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                numberOfLines={1}
              >
                {title}
              </Text>
              {peer?.username ? (
                <Text
                  className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  numberOfLines={1}
                >
                  @{peer.username}
                </Text>
              ) : null}
            </View>
            {Boolean(timeLabel) && (
              <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {timeLabel}
              </Text>
            )}
          </View>
          <Text
            className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
            numberOfLines={1}
          >
            {snippet}
          </Text>
        </View>
      </Pressable>

      <View className="flex-row items-center gap-2">
        <Pressable
          disabled={busy}
          onPress={onAccept}
          style={{ backgroundColor: shared.storyUnviewed, opacity: busy ? 0.5 : 1 }}
          className="flex-1 py-2 rounded-full items-center justify-center active:opacity-85"
        >
          <Text className="text-xs font-semibold text-dark-on-primary">Accept</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={onDelete}
          style={{ opacity: busy ? 0.5 : 1 }}
          className="flex-1 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
        >
          <Text
            style={{ color: palette.onSurfaceVariant }}
            className="text-xs font-semibold"
          >
            Delete
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function MessageRequestsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();

  const requestsQuery = useQuery({
    queryKey: ['conversations', 'requests'],
    queryFn: () => chatApi.listRequests(),
  });

  const acceptMutation = useMutation({
    mutationFn: (conversationId: string) => chatApi.acceptRequest(conversationId),
    onSuccess: (conv) => {
      void queryClient.invalidateQueries({ queryKey: ['conversations', 'requests'] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast('Request Accepted', undefined, 'success');
      if (conv?.id) {
        router.push(`/chat/${conv.id}` as never);
      }
    },
    onError: (err: Error) => {
      showToast('Failed', err.message || 'Could not accept request.', 'error');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (conversationId: string) => chatApi.rejectRequest(conversationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['conversations', 'requests'] });
      showToast('Request Deleted', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Failed', err.message || 'Could not delete request.', 'error');
    },
  });

  const requests = requestsQuery.data || [];
  const busy = acceptMutation.isPending || rejectMutation.isPending;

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
          Message Requests
        </Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
        ListHeaderComponent={
          <Text className="text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
            People you don&apos;t follow want to send you a direct message.
          </Text>
        }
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
              <ActivityIndicator size="small" color={palette.primary} />
            </View>
          ) : (
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2.5">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center">
                <Inbox size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                No message requests
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Pending requests from people you don&apos;t follow will appear here.
              </Text>
              <Pressable
                onPress={() => router.back()}
                className="mt-1 px-4 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high active:opacity-80"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Back to messages
                </Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item }) => (
          <RequestRow
            request={item}
            busy={busy}
            onPress={() => router.push(`/chat/${item.id}` as never)}
            onAccept={() => acceptMutation.mutate(item.id)}
            onDelete={() => rejectMutation.mutate(item.id)}
          />
        )}
      />
    </Screen>
  );
}
