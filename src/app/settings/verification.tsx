import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowLeft, BadgeCheck, CheckCircle2, Clock, XCircle } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import type { VerificationCategory } from '@/types';

const CATEGORIES: Array<{ value: VerificationCategory; label: string }> = [
  { value: 'creator', label: 'Creator' },
  { value: 'brand', label: 'Brand' },
  { value: 'public_figure', label: 'Public Figure' },
  { value: 'journalist', label: 'Journalist' },
  { value: 'government', label: 'Official' },
  { value: 'other', label: 'Other' },
];

export default function VerificationSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [category, setCategory] = React.useState<VerificationCategory>('creator');
  const [reason, setReason] = React.useState('');
  const [documentUrl, setDocumentUrl] = React.useState('');

  const statusQuery = useQuery({
    queryKey: ['verification-status'],
    queryFn: () => profileApi.getVerificationStatus(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      profileApi.requestVerification({
        category,
        reason: reason.trim(),
        documentUrl: documentUrl.trim() || undefined,
      }),
    onSuccess: () => {
      setReason('');
      setDocumentUrl('');
      void queryClient.invalidateQueries({ queryKey: ['verification-status'] });
      showToast('Verification Requested', 'Your application has been submitted for review.', 'success');
    },
    onError: (err: Error) => {
      showToast('Request Failed', err.message || 'Could not submit application.', 'error');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => profileApi.cancelVerificationRequest(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['verification-status'] });
      showToast('Application Cancelled', 'Pending verification request withdrawn.', 'success');
    },
    onError: (err: Error) => {
      showToast('Cancel Failed', err.message || 'Could not withdraw request.', 'error');
    },
  });

  const status = statusQuery.data;
  const trimmedLen = reason.trim().length;
  const canSubmit = trimmedLen >= 100 && trimmedLen <= 1000 && !submitMutation.isPending;

  return (
    <Screen keyboardAvoiding edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Verification</Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {statusQuery.isLoading ? (
          <ActivityIndicator className="my-12" />
        ) : status?.verified ? (
          <View className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-5 gap-2">
            <View className="flex-row items-center gap-2">
              <CheckCircle2 size={20} color="#3b82f6" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Verified Account
              </Text>
              <BadgeCheck size={16} color="#3b82f6" />
            </View>
            <Text className="text-xs text-zinc-600 dark:text-zinc-300">
              Category: {status.category || 'Creator'}
              {status.verifiedAt
                ? ` · Since ${format(new Date(status.verifiedAt), 'MMM d, yyyy')}`
                : ''}
            </Text>
          </View>
        ) : status?.pendingRequest ? (
          <View className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 gap-3">
            <View className="flex-row items-center gap-2">
              <Clock size={18} color="#f59e0b" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Application Pending Review
              </Text>
            </View>
            <Text className="text-xs text-zinc-600 dark:text-zinc-300">
              Submitted as {status.pendingRequest.category} on{' '}
              {format(new Date(status.pendingRequest.createdAt), 'MMM d, yyyy')}.
            </Text>
            <Button
              variant="outline"
              size="sm"
              title={cancelMutation.isPending ? 'Cancelling...' : 'Withdraw Application'}
              disabled={cancelMutation.isPending}
              onPress={() => cancelMutation.mutate()}
            />
          </View>
        ) : (
          <View className="gap-4">
            {status?.lastRejection ? (
              <View className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 gap-1">
                <View className="flex-row items-center gap-2">
                  <XCircle size={16} color="#ef4444" />
                  <Text className="text-sm font-bold text-red-500">Previous Request Declined</Text>
                </View>
                <Text className="text-xs text-zinc-700 dark:text-zinc-300">
                  {status.lastRejection.reason}
                </Text>
              </View>
            ) : null}

            <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {CATEGORIES.map((c) => {
                  const selected = category === c.value;
                  return (
                    <Pressable
                      key={c.value}
                      onPress={() => setCategory(c.value)}
                      className={`rounded-full border px-3 py-1.5 ${
                        selected
                          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          selected
                            ? 'text-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View>
                <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Why should your account be verified? ({trimmedLen}/100 min)
                </Text>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  textAlignVertical="top"
                  maxLength={1000}
                  placeholder="Describe your public presence, notable work, or official organization (at least 100 characters)..."
                  placeholderTextColor="#71717a"
                  className="min-h-[120px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              <View>
                <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Supporting Link (Optional)
                </Text>
                <TextInput
                  value={documentUrl}
                  onChangeText={setDocumentUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="https://official-site.com/..."
                  placeholderTextColor="#71717a"
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              <Button
                title={submitMutation.isPending ? 'Submitting...' : 'Submit Application'}
                disabled={!canSubmit}
                loading={submitMutation.isPending}
                onPress={() => submitMutation.mutate()}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
