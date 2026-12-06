import * as React from 'react';
import { Image, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { socialApi } from '@/lib/social-api';
import type { Post } from '@/types';

export function EditPostModal({
  post,
  onClose,
}: {
  post: Post | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [body, setBody] = React.useState('');
  const [removeImage, setRemoveImage] = React.useState(false);

  React.useEffect(() => {
    if (!post) return;
    setBody(post.body || '');
    setRemoveImage(false);
  }, [post]);

  const editMutation = useMutation({
    mutationFn: () =>
      socialApi.editPost(post!.id, {
        body: body.trim(),
        ...(removeImage ? { removeImage: true } : {}),
      }),
    onSuccess: (updated) => {
      queryClient.setQueriesData<{ pages?: Array<{ data?: Post[] }> }>(
        { queryKey: ['feed'] },
        (old) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: (page.data || []).map((p) =>
                p.id === updated.id ? { ...p, ...updated, body: updated.body } : p
              ),
            })),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: ['post', post?.id] });
      showToast('Post updated', undefined, 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Could not edit post', err.message || 'Please try again.', 'error');
    },
  });

  return (
    <Modal visible={Boolean(post)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
        <View className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">Edit post</Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <TextInput
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={500}
            placeholder="What's happening?"
            placeholderTextColor="#71717a"
            className="min-h-[110px] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
          />

          {post?.imageUrl && !removeImage ? (
            <View className="relative mb-4 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
              <Image source={{ uri: post.imageUrl }} className="w-full h-36" resizeMode="cover" />
              <Pressable
                onPress={() => setRemoveImage(true)}
                className="absolute top-2 right-2 rounded-full bg-black/75 px-3 py-1.5 flex-row items-center gap-1"
              >
                <X size={13} color="#ffffff" />
                <Text className="text-xs font-semibold text-white">Remove</Text>
              </Pressable>
            </View>
          ) : null}

          <View className="flex-row gap-2.5">
            <Button variant="secondary" title="Cancel" className="flex-1" onPress={onClose} />
            <Button
              title={editMutation.isPending ? 'Saving...' : 'Save changes'}
              disabled={!body.trim() || editMutation.isPending}
              className="flex-1"
              onPress={() => editMutation.mutate()}
            />
          </View>
        </View>
      </KeyboardShiftView>
    </Modal>
  );
}
