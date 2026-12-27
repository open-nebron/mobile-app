import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { MessageSquare, Send, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { useAppTheme } from '@/lib/theme';
import { getWsClient } from '@/hooks/useWs';
import type { ChatMessage, SpaceThread } from '@/types';

export function ThreadChatModal({
  thread,
  onClose,
}: {
  thread: SpaceThread | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const [body, setBody] = React.useState('');
  const listRef = React.useRef<FlatList<ChatMessage>>(null);

  const convId = thread?.threadConversationId || null;

  const messagesQuery = useQuery({
    queryKey: ['messages', convId],
    queryFn: () => chatApi.listMessages(convId!, { limit: 60 }),
    enabled: Boolean(convId),
  });

  React.useEffect(() => {
    if (!convId) return;
    getWsClient().subscribeChannel(convId);
  }, [convId]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!convId || !body.trim()) return;
      await chatApi.sendMessageHttp(convId, body.trim());
    },
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['messages', convId] });
      requestAnimationFrame(() =>
        listRef.current?.scrollToOffset({ offset: 0, animated: true })
      );
    },
    onError: (err: Error) => {
      showToast('Send failed', err.message || 'Could not post reply.', 'error');
    },
  });

  const reversedMessages = React.useMemo(() => {
    const raw = messagesQuery.data?.data || [];
    return [...raw].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [messagesQuery.data]);

  return (
    <Modal visible={Boolean(thread)} animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView
        mode="modal"
        className="bg-light-surface dark:bg-dark-surface"
        onKeyboardShow={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
      >
        <View className="pt-12 pb-3 px-4 border-b border-light-outline-variant/40 dark:border-dark-outline-variant flex-row items-center justify-between bg-light-surface-container-low dark:bg-dark-surface-container">
          <View className="flex-row items-center gap-2 flex-1 mr-2">
            <MessageSquare size={17} color={shared.infoBlue} />
            <View className="flex-1">
              <Text
                className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                numberOfLines={1}
              >
                {thread?.title || 'Thread'}
              </Text>
              {thread?.author ? (
                <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Started by @{thread.author.username}
                </Text>
              ) : null}
            </View>
          </View>
          <Pressable onPress={onClose} className="p-1">
            <X size={20} color={palette.onSurfaceVariant} />
          </Pressable>
        </View>

        {messagesQuery.isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={reversedMessages}
            inverted
            keyExtractor={(m: ChatMessage) => m.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ padding: 16, gap: 14 }}
            ListFooterComponent={
              thread?.starterMessage && !reversedMessages.some((m) => m.id === thread.starterMessage?.id) ? (
                <View className="mb-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                  <Text className="text-xs font-semibold text-zinc-500 mb-1">
                    Original post
                  </Text>
                  <Text className="text-sm text-zinc-900 dark:text-zinc-100">
                    {thread.starterMessage.body}
                  </Text>
                </View>
              ) : undefined
            }
            renderItem={({ item }) => (
              <View className="flex-row gap-3 items-start">
                <Avatar
                  uri={item.senderProfile?.avatarUrl}
                  name={item.senderProfile?.name || item.senderProfile?.username || 'Member'}
                  size="sm"
                />
                <View className="flex-1">
                  <View className="flex-row items-baseline gap-2">
                    <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.senderProfile?.name || item.senderProfile?.username || 'Member'}
                    </Text>
                    <Text className="text-[10px] text-zinc-500">
                      {format(new Date(item.createdAt), 'HH:mm')}
                    </Text>
                  </View>
                  <Text className="mt-0.5 text-sm text-zinc-800 dark:text-zinc-200">
                    {item.deleted ? 'Message deleted' : item.body}
                  </Text>
                </View>
              </View>
            )}
            ListEmptyComponent={
              <Text className="py-12 text-center text-xs text-zinc-500">
                No replies in this thread yet.
              </Text>
            }
          />
        )}

        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-3 pb-7 flex-row items-center gap-2">
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Reply in thread..."
            placeholderTextColor="#71717a"
            className="flex-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-4 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          />
          <Pressable
            disabled={!body.trim() || sendMutation.isPending}
            onPress={() => sendMutation.mutate()}
            className={`h-9 w-9 rounded-full items-center justify-center ${
              body.trim() ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-800'
            }`}
          >
            <Send size={15} color="#3b82f6" />
          </Pressable>
        </View>
      </KeyboardShiftView>
    </Modal>
  );
}
