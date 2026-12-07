import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Send, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { CommentThreadItem } from './CommentThreadItem';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { detectTrailingSocialToken, replaceTrailingSocialToken } from '@/lib/social-tokens';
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
  const [sort, setSort] = React.useState<'top' | 'new'>('new');
  const [replyTo, setReplyTo] = React.useState<Comment | null>(null);

  const isReel = post?.contentType === 'reel';

  const { data: comments = [], isLoading, refetch } = useQuery({
    queryKey: ['post-comments', post?.id, post?.contentType, sort],
    queryFn: () =>
      isReel
        ? reelsApi.getComments(post!.id, 40)
        : socialApi.getComments(post!.id, { limit: 40, sort }),
    enabled: Boolean(visible && post?.id),
  });

  const activeToken = React.useMemo(() => detectTrailingSocialToken(text), [text]);
  const mentionQuery = useQuery({
    queryKey: ['comment-mentions', activeToken?.query || ''],
    queryFn: () => socialApi.searchUsers(activeToken!.query, 6),
    enabled: Boolean(visible && activeToken?.trigger === '@' && activeToken.query.length >= 1),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      isReel
        ? reelsApi.createComment(post!.id, text.trim())
        : socialApi.createComment(post!.id, text.trim(), replyTo?.id ?? null),
    onSuccess: () => {
      setText('');
      setReplyTo(null);
      void queryClient.invalidateQueries({ queryKey: ['post-comments', post?.id] });
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  const refreshAll = () => {
    void refetch();
    void queryClient.invalidateQueries({ queryKey: ['feed'] });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
        <KeyboardShiftView
          mode="modal"
          className="bg-zinc-50 dark:bg-zinc-950"
        >
        <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between bg-white dark:bg-zinc-950">
          <View className="flex-row items-center gap-3">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Comments ({post?.commentCount ?? comments.length})
            </Text>
            {!isReel ? (
              <View className="flex-row rounded-full bg-zinc-100 dark:bg-zinc-900 p-0.5 border border-zinc-200 dark:border-zinc-800">
                {(['new', 'top'] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    onPress={() => setSort(mode)}
                    className={`px-2.5 py-0.5 rounded-full ${
                      sort === mode ? 'bg-white dark:bg-zinc-800' : ''
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-semibold capitalize ${
                        sort === mode
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-500'
                      }`}
                    >
                      {mode}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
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
              <CommentThreadItem
                comment={item}
                targetId={post?.id || ''}
                targetType={isReel ? 'reel' : 'post'}
                postAuthorId={post?.author?.userId}
                onReply={(c) => setReplyTo(c)}
                onChanged={refreshAll}
                onCloseModal={onClose}
              />
            )}
          />
        )}

        <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 pb-7 gap-2">
          {replyTo ? (
            <View className="flex-row items-center justify-between bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5 rounded-lg">
              <Text className="text-xs text-zinc-500">
                Replying to @{replyTo.author?.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <X size={14} color="#71717a" />
              </Pressable>
            </View>
          ) : null}

          {activeToken?.trigger === '@' && (mentionQuery.data || []).length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2 pb-1"
            >
              {(mentionQuery.data || []).map((u) => (
                <Pressable
                  key={u.userId}
                  onPress={() => setText((prev) => replaceTrailingSocialToken(prev, u.username))}
                  className="flex-row items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1"
                >
                  <Avatar uri={u.avatarUrl} name={u.name || u.username} size="xs" />
                  <Text className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    @{u.username}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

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
                color={text.trim() ? '#3b82f6' : '#71717a'}
              />
            </Pressable>
          </View>
        </View>
        </KeyboardShiftView>
      </SafeAreaProvider>
    </Modal>
  );
}
