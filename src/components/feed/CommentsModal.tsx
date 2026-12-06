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
import { formatDistanceToNowStrict } from 'date-fns';
import { Heart, Send, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import type { Comment, Post } from '@/types';

export function CommentsModal({
  post,
  visible,
  onClose,
}: {
  post: Post | null;
  visible: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [text, setText] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<Comment | null>(null);

  const isReel = post?.contentType === 'reel';

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ['post-comments', post?.id, post?.contentType],
    queryFn: () =>
      isReel
        ? reelsApi.getComments(post!.id, 40)
        : socialApi.getComments(post!.id, { limit: 40, sort: 'new' }),
    enabled: Boolean(visible && post?.id),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      isReel
        ? reelsApi.createComment(post!.id, text.trim())
        : socialApi.createComment(post!.id, text.trim(), replyTo?.id ?? null),
    onSuccess: () => {
      setText('');
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['post-comments', post?.id, post?.contentType] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  const toggleCommentLike = async (comment: Comment) => {
    const key = ['post-comments', post?.id, post?.contentType];
    const nextLiked = !comment.likedByViewer;
    queryClient.setQueryData<Comment[]>(key, (prev = []) =>
      prev.map((c) =>
        c.id === comment.id
          ? {
              ...c,
              likedByViewer: nextLiked,
              likeCount: Math.max(0, (c.likeCount ?? 0) + (nextLiked ? 1 : -1)),
            }
          : c
      )
    );
    try {
      if (comment.likedByViewer) {
        await socialApi.unlikeComment(comment.id);
      } else {
        await socialApi.likeComment(comment.id);
      }
    } catch {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView
        mode="modal"
        className="bg-zinc-50 dark:bg-zinc-950"
      >
        <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between bg-white dark:bg-zinc-950">
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Comments ({post?.commentCount ?? comments.length})
          </Text>
          <Pressable onPress={onClose} className="p-1">
            <X size={20} color="#71717a" />
          </Pressable>
        </View>

        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="small" color="#71717a" />
          </View>
        ) : (
          <FlatList
            data={comments}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerClassName="p-4 gap-4"
            ListEmptyComponent={
              <Text className="text-center text-sm text-zinc-500 py-10">
                No comments yet. Start the conversation!
              </Text>
            }
            renderItem={({ item }) => (
              <View className="flex-row gap-3 items-start">
                <Avatar
                  uri={item.author?.avatarUrl}
                  name={item.author?.name || item.author?.username}
                  size="sm"
                />
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.author?.name || item.author?.username}
                    </Text>
                    <Text className="text-[11px] text-zinc-500">
                      {item.createdAt
                        ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
                        : ''}
                    </Text>
                  </View>
                  <Text className="text-sm text-zinc-800 dark:text-zinc-200">
                    {item.body}
                  </Text>
                  <View className="flex-row items-center gap-4 pt-1">
                    <Pressable
                      onPress={() => toggleCommentLike(item)}
                      className="flex-row items-center gap-1"
                    >
                      <Heart
                        size={13}
                        color={item.likedByViewer ? '#ef4444' : '#71717a'}
                        fill={item.likedByViewer ? '#ef4444' : 'transparent'}
                      />
                      <Text className="text-[11px] text-zinc-500">
                        {item.likeCount ?? 0}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setReplyTo(item)}>
                      <Text className="text-[11px] font-medium text-zinc-500">
                        Reply
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
          />
        )}

        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 pb-7 gap-2">
          {replyTo && (
            <View className="flex-row items-center justify-between bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 rounded-lg">
              <Text className="text-xs text-zinc-500">
                Replying to @{replyTo.author?.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <X size={14} color="#71717a" />
              </Pressable>
            </View>
          )}
          <View className="flex-row items-center gap-2">
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Write a comment..."
              placeholderTextColor="#71717a"
              className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <Pressable
              disabled={!text.trim() || createMutation.isPending}
              onPress={() => createMutation.mutate()}
              className={`w-10 h-10 rounded-full items-center justify-center ${
                text.trim()
                  ? 'bg-zinc-900 dark:bg-zinc-100'
                  : 'bg-zinc-300 dark:bg-zinc-800'
              }`}
            >
              <Send
                size={16}
                color={text.trim() ? '#71717a' : '#71717a'}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardShiftView>
    </Modal>
  );
}
