import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowLeft, Heart, Lock, Pencil, Reply, Send, Trash2, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ActionSheetModal, ConfirmModal, type CustomSheetAction } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { useProfile } from '@/hooks/useProfile';
import { getWsClient } from '@/hooks/useWs';
import type { ChatMessage } from '@/types';

export default function ChatRoomScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const [body, setBody] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessage | null>(null);
  const [typingUser, setTypingUser] = React.useState<string | null>(null);
  const [actionMsg, setActionMsg] = React.useState<ChatMessage | null>(null);
  const [encryptionOpen, setEncryptionOpen] = React.useState(false);

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
  });

  const conversation = React.useMemo(
    () => (conversationsQuery.data || []).find((c) => c.id === conversationId),
    [conversationsQuery.data, conversationId]
  );

  const messagesQuery = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId!, { limit: 50 }),
    enabled: Boolean(conversationId),
  });

  const messages = React.useMemo(() => {
    const raw = messagesQuery.data?.data || [];
    return [...raw].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [messagesQuery.data]);

  React.useEffect(() => {
    if (!conversationId) return;
    const ws = getWsClient();
    ws.subscribeChannel(conversationId);
    const lastId = messages[messages.length - 1]?.id;
    if (lastId) {
      chatApi.markRead(conversationId, lastId).catch(() => undefined);
    }

    const offTypingStart = ws.on('typing.start', (p: { conversationId?: string; userId?: string }) => {
      if (p?.conversationId === conversationId && p.userId && p.userId !== profile?.userId) {
        setTypingUser('Typing...');
      }
    });
    const offTypingStop = ws.on('typing.stop', (p: { conversationId?: string }) => {
      if (p?.conversationId === conversationId) {
        setTypingUser(null);
      }
    });

    return () => {
      offTypingStart();
      offTypingStop();
    };
  }, [conversationId, profile?.userId, messages.length]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      const trimmed = body.trim();
      if (!trimmed || !conversationId) return;
      if (editingMsg) {
        await chatApi.editMessage(conversationId, editingMsg.id, trimmed);
      } else {
        await chatApi.sendMessageHttp(conversationId, trimmed, {
          replyToId: replyTo?.id,
        });
      }
    },
    onSuccess: () => {
      setBody('');
      setReplyTo(null);
      setEditingMsg(null);
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (err: Error) => {
      showToast('Could not send message', err.message || 'Please try again.', 'error');
    },
  });

  const title =
    conversation?.kind === 'group'
      ? conversation.name || 'Group Chat'
      : conversation?.peerProfile?.name ||
        conversation?.peerProfile?.username ||
        'Conversation';

  const isPendingRequest =
    conversation?.isPending ||
    conversation?.requestState === 'pending' ||
    conversation?.request_state === 'pending';

  const handleLongPressMessage = (msg: ChatMessage) => {
    setActionMsg(msg);
  };

  const sheetActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!actionMsg) return [];
    const isSelf = actionMsg.senderId === profile?.userId;
    const actions: CustomSheetAction[] = [
      {
        label: 'Reply',
        icon: <Reply size={16} color="#71717a" />,
        onPress: () => setReplyTo(actionMsg),
      },
      {
        label: 'React ❤️',
        icon: <Heart size={16} color="#ef4444" />,
        onPress: () => {
          chatApi.addReaction(conversationId!, actionMsg.id, '❤️').then(() => {
            queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
          });
        },
      },
    ];
    if (isSelf && !actionMsg.deleted) {
      actions.push({
        label: 'Edit',
        icon: <Pencil size={16} color="#71717a" />,
        onPress: () => {
          setEditingMsg(actionMsg);
          setBody(actionMsg.body);
        },
      });
      actions.push({
        label: 'Delete',
        destructive: true,
        icon: <Trash2 size={16} color="#ef4444" />,
        onPress: () => {
          chatApi.deleteMessage(conversationId!, actionMsg.id).then(() => {
            queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
          });
        },
      });
    }
    return actions;
  }, [actionMsg, conversationId, profile?.userId, queryClient]);

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View className="h-14 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
            <Pressable onPress={() => router.back()} className="p-1.5">
              <ArrowLeft size={20} color="#71717a" />
            </Pressable>
            <Avatar
              uri={conversation?.peerProfile?.avatarUrl}
              name={title}
              size="sm"
            />
            <View className="flex-1 min-w-0">
              <Text
                className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
                numberOfLines={1}
              >
                {title}
              </Text>
              {typingUser && (
                <Text className="text-[11px] text-emerald-500">{typingUser}</Text>
              )}
            </View>
          </View>

          <Pressable
            onPress={() => setEncryptionOpen(true)}
            className="p-2"
          >
            <Lock size={16} color="#10b981" />
          </Pressable>
        </View>

        {isPendingRequest && (
          <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex-row items-center justify-between gap-3">
            <Text className="text-xs text-zinc-700 dark:text-zinc-300 flex-1">
              Message request — accept to move into your inbox.
            </Text>
            <View className="flex-row gap-2">
              <Button
                title="Accept"
                size="sm"
                onPress={async () => {
                  await chatApi.acceptRequest(conversationId!);
                  queryClient.invalidateQueries({ queryKey: ['conversations'] });
                }}
              />
              <Button
                title="Decline"
                size="sm"
                variant="outline"
                onPress={async () => {
                  await chatApi.rejectRequest(conversationId!);
                  queryClient.invalidateQueries({ queryKey: ['conversations'] });
                  router.back();
                }}
              />
            </View>
          </View>
        )}

        {messagesQuery.isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="small" color="#71717a" />
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(m) => m.id || m.clientId || String(Math.random())}
            contentContainerClassName="px-4 py-3 gap-2"
            renderItem={({ item }) => {
              const isSelf = item.senderId === profile?.userId;
              const time = item.createdAt
                ? format(new Date(item.createdAt), 'h:mm a')
                : '';

              return (
                <Pressable
                  onLongPress={() => handleLongPressMessage(item)}
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 ${
                    isSelf
                      ? 'self-end bg-zinc-900 dark:bg-zinc-100 rounded-br-sm'
                      : 'self-start bg-zinc-200 dark:bg-zinc-800 rounded-bl-sm'
                  }`}
                >
                  {item.replyTo && (
                    <View className="border-l-2 border-zinc-400 pl-2 mb-1 opacity-80">
                      <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
                        {item.replyTo.deleted ? '(deleted)' : item.replyTo.body}
                      </Text>
                    </View>
                  )}
                  <Text
                    className={`text-sm ${
                      item.deleted ? 'italic opacity-65' : ''
                    } ${
                      isSelf
                        ? 'text-white dark:text-zinc-950'
                        : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {item.deleted ? 'Message deleted' : item.body}
                  </Text>
                  <View className="flex-row items-center justify-end gap-1 mt-0.5">
                    {item.encrypted && <Lock size={10} color="#10b981" />}
                    {item.editedAt && (
                      <Text className="text-[10px] text-zinc-400">(edited)</Text>
                    )}
                    <Text className="text-[10px] text-zinc-400">{time}</Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}

        {/* Composer */}
        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2.5 gap-2">
          {(replyTo || editingMsg) && (
            <View className="flex-row items-center justify-between bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 rounded-lg">
              <Text className="text-xs text-zinc-500 flex-1" numberOfLines={1}>
                {editingMsg ? `Editing: ${editingMsg.body}` : `Replying: ${replyTo?.body}`}
              </Text>
              <Pressable
                onPress={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                }}
              >
                <X size={14} color="#71717a" />
              </Pressable>
            </View>
          )}
          <View className="flex-row items-center gap-2">
            <TextInput
              value={body}
              onChangeText={(val) => {
                setBody(val);
                if (conversationId) {
                  getWsClient().sendTyping(conversationId, val.trim().length > 0);
                }
              }}
              placeholder="Message..."
              placeholderTextColor="#71717a"
              multiline
              className="flex-1 max-h-28 rounded-2xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <Pressable
              disabled={!body.trim() || sendMutation.isPending}
              onPress={() => sendMutation.mutate()}
              className={`w-10 h-10 rounded-full items-center justify-center ${
                body.trim()
                  ? 'bg-zinc-900 dark:bg-zinc-100'
                  : 'bg-zinc-300 dark:bg-zinc-800'
              }`}
            >
              <Send size={16} color="#71717a" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <ActionSheetModal
        visible={Boolean(actionMsg)}
        title="Message actions"
        actions={sheetActions}
        onClose={() => setActionMsg(null)}
      />

      <ConfirmModal
        visible={encryptionOpen}
        title="End-to-End Encryption"
        message="Private conversations automatically upgrade to End-to-End Encryption when all participants have published keys."
        confirmLabel="Got it"
        cancelLabel="Close"
        onConfirm={() => undefined}
        onClose={() => setEncryptionOpen(false)}
      />
    </Screen>
  );
}
