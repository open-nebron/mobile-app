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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Search, Users, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { ApiError } from '@/lib/api-client';
import { useConversationDisplay } from '@/hooks/useUser';
import type { ChatMessage, Conversation } from '@/types/chat';

function ForwardRow({
  item,
  active,
  onPress,
}: {
  item: Conversation;
  active: boolean;
  onPress: () => void;
}) {
  const { title, avatarUrl } = useConversationDisplay(item);
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-3 px-3 py-2.5 rounded-xl mb-1 ${
        active ? 'bg-zinc-200 dark:bg-zinc-800' : ''
      }`}
    >
      {item.kind === 'group' ? (
        <View className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 items-center justify-center">
          <Users size={16} color="#71717a" />
        </View>
      ) : (
        <Avatar uri={avatarUrl} name={title} size="sm" />
      )}
      <Text
        className="flex-1 text-sm font-medium text-zinc-900 dark:text-zinc-100"
        numberOfLines={1}
      >
        {title}
      </Text>
      {active && <Check size={16} color="#10b981" />}
    </Pressable>
  );
}

interface ForwardMessageModalProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function ForwardMessageModal({ message, onClose }: ForwardMessageModalProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [comment, setComment] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [encryptConfirmVisible, setEncryptConfirmVisible] = React.useState(false);

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
    enabled: Boolean(message),
  });

  const filtered = React.useMemo(() => {
    const all = conversationsQuery.data || [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const peer = (c.peerProfile?.name || c.peerProfile?.username || '').toLowerCase();
      return name.includes(q) || peer.includes(q);
    });
  }, [conversationsQuery.data, search]);

  const performForward = async (encryptionFallback?: 'encrypt_error') => {
    if (!selectedId || !message || sending) return;
    setSending(true);
    try {
      const finalBody = comment.trim()
        ? `${comment.trim()}\n\n${message.body || ''}`
        : message.body || '';
      await chatApi.sendMessageHttp(selectedId, finalBody, {
        forwardOf: {
          messageId: message.id,
          conversationId: message.conversationId,
          senderId: message.senderId,
        },
        ...(encryptionFallback ? { encryptionFallback } : {}),
      });
      queryClient.invalidateQueries({ queryKey: ['messages', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast('Message forwarded', undefined, 'success');
      setSelectedId(null);
      setComment('');
      setSearch('');
      onClose();
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 403 && apiErr?.code === 'encryption_required') {
        setEncryptConfirmVisible(true);
      } else {
        showToast(
          'Forward failed',
          err instanceof Error ? err.message : 'Could not forward message',
          'error'
        );
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={Boolean(message)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
        <View className="h-[80%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 pb-6 gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Forward Message
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          {message && (
            <View className="rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2">
              <Text className="text-xs text-zinc-500 italic" numberOfLines={2}>
                "{message.body || '(message)'}"
              </Text>
            </View>
          )}

          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Add an optional comment..."
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
          />

          <View className="flex-row items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
            <Search size={15} color="#71717a" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search conversations..."
              placeholderTextColor="#71717a"
              className="flex-1 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </View>

          {conversationsQuery.isLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(c: Conversation) => c.id}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              className="flex-1"
              renderItem={({ item }) => (
                <ForwardRow
                  item={item}
                  active={selectedId === item.id}
                  onPress={() => setSelectedId(item.id)}
                />
              )}
            />
          )}

          <Button
            title={sending ? 'Forwarding...' : 'Forward'}
            disabled={!selectedId || sending}
            loading={sending}
            onPress={() => void performForward()}
          />
        </View>
      </KeyboardShiftView>

      <ConfirmModal
        visible={encryptConfirmVisible}
        title="Encrypted Conversation"
        message="This recipient has End-to-End Encryption enabled on Web, and Signal keys are not initialized on this device yet. Forward unencrypted?"
        confirmLabel="Forward unencrypted"
        cancelLabel="Cancel"
        onConfirm={() => void performForward('encrypt_error')}
        onClose={() => setEncryptConfirmVisible(false)}
      />
    </Modal>
  );
}
