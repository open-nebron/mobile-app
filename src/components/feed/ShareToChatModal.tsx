import * as React from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Send, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { socialApi } from '@/lib/social-api';
import type { Conversation, Post } from '@/types';

export function ShareToChatModal({
  post,
  onClose,
}: {
  post: Post | null;
  onClose: () => void;
}) {
  const { showToast } = useToast();

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 30 }),
    enabled: Boolean(post),
  });

  const sendMutation = useMutation({
    mutationFn: async (conv: Conversation) => {
      if (!post) return;
      const snippet = post.body ? `${post.body.slice(0, 140)} ` : '';
      const msg = `Shared @${post.author?.username || 'user'}'s post: ${snippet}(/posts/${post.id})`;
      await chatApi.sendMessageHttp(conv.id, msg);
      await socialApi.sharePost(post.id).catch(() => undefined);
    },
    onSuccess: () => {
      showToast('Sent to chat', undefined, 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Share failed', err.message || 'Could not send to conversation.', 'error');
    },
  });

  return (
    <Modal visible={Boolean(post)} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="max-h-[70%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Share to chat
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          {conversationsQuery.isLoading ? (
            <ActivityIndicator className="my-10" />
          ) : (
            <FlatList
              data={conversationsQuery.data || []}
              keyExtractor={(c) => c.id}
              renderItem={({ item }) => {
                const label =
                  item.kind === 'group'
                    ? item.name || 'Group Chat'
                    : item.peerProfile?.name || item.peerProfile?.username || 'Chat';
                return (
                  <Pressable
                    disabled={sendMutation.isPending}
                    onPress={() => sendMutation.mutate(item)}
                    className="flex-row items-center justify-between py-3 border-b border-zinc-100 dark:border-zinc-900"
                  >
                    <View className="flex-row items-center gap-3 flex-1 mr-3">
                      <Avatar uri={item.peerProfile?.avatarUrl} name={label} size="sm" />
                      <Text
                        className="text-sm font-medium text-zinc-900 dark:text-zinc-100 shrink"
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    </View>
                    <Send size={16} color="#3b82f6" />
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text className="py-10 text-center text-xs text-zinc-500">
                  No conversations available yet.
                </Text>
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
