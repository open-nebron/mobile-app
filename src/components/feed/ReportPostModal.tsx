import * as React from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { socialApi } from '@/lib/social-api';

const REPORT_REASONS = [
  { key: 'spam', label: 'Spam' },
  { key: 'harassment', label: 'Harassment' },
  { key: 'hate', label: 'Hate speech' },
  { key: 'sexual', label: 'Sexual content' },
  { key: 'violence', label: 'Violence' },
  { key: 'impersonation', label: 'Impersonation' },
  { key: 'other', label: 'Other' },
] as const;

type ReasonKey = (typeof REPORT_REASONS)[number]['key'];

export function ReportPostModal({
  postId,
  targetType = 'post',
  targetId,
  title,
  onClose,
}: {
  postId?: string | null;
  targetType?: 'post' | 'message' | 'user' | 'comment';
  targetId?: string | null;
  title?: string;
  onClose: () => void;
}) {
  const effectiveId = targetId ?? postId ?? null;
  const { showToast } = useToast();
  const [reason, setReason] = React.useState<ReasonKey>('spam');
  const [details, setDetails] = React.useState('');

  const mutation = useMutation({
    mutationFn: () =>
      socialApi.createReport({
        targetType,
        targetId: effectiveId!,
        reason,
        ...(details.trim() ? { details: details.trim() } : {}),
      }),
    onSuccess: () => {
      setDetails('');
      showToast('Report submitted', 'Thank you for keeping Nebron safe.', 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Report failed', err.message || 'Please try again.', 'error');
    },
  });

  return (
    <Modal visible={Boolean(effectiveId)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
        <View className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {title || `Report ${targetType}`}
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap gap-2 mb-4">
            {REPORT_REASONS.map((r) => {
              const selected = reason === r.key;
              return (
                <Pressable
                  key={r.key}
                  onPress={() => setReason(r.key)}
                  className={`rounded-full border px-3 py-1.5 ${
                    selected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      selected
                        ? 'text-white dark:text-zinc-900'
                        : 'text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {r.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={details}
            onChangeText={setDetails}
            placeholder="Optional details..."
            placeholderTextColor="#71717a"
            multiline
            className="min-h-[80px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
          />

          <Button
            variant="destructive"
            title={mutation.isPending ? 'Submitting...' : 'Submit Report'}
            disabled={mutation.isPending}
            onPress={() => mutation.mutate()}
          />
        </View>
      </KeyboardShiftView>
    </Modal>
  );
}
