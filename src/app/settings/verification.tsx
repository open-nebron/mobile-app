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
import { ArrowLeft, BadgeCheck, Clock, XCircle } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { useAppTheme } from '@/lib/theme';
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
  const { palette, shared } = useAppTheme();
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
    <Screen keyboardAvoiding edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center gap-2.5 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
          accessibilityLabel="Back to Settings"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
          Verification
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 44 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {statusQuery.isLoading ? (
          <ActivityIndicator className="my-12" color={palette.primary} />
        ) : status?.verified ? (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <View
                style={{ backgroundColor: `${shared.infoBlue}26` }}
                className="w-11 h-11 rounded-full items-center justify-center"
              >
                <BadgeCheck size={22} color={shared.infoBlue} />
              </View>
              <View className="flex-1 min-w-0">
                <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Verified Account
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {status.category || 'Creator'}
                  {status.verifiedAt
                    ? ` · Verified ${format(new Date(status.verifiedAt), 'MMM d, yyyy')}`
                    : ''}
                </Text>
              </View>
            </View>
            <View className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
              <Text
                style={{ color: shared.storyUnviewed }}
                className="text-xs font-mono font-medium"
              >
                Active
              </Text>
            </View>
          </View>
        ) : status?.pendingRequest ? (
          <View className="rounded-lg bg-light-secondary-container/40 dark:bg-dark-secondary-container/35 p-4 gap-3">
            <View className="flex-row items-center gap-2">
              <Clock size={18} color={palette.secondary} />
              <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Application Pending Review
              </Text>
            </View>
            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Submitted as {status.pendingRequest.category} on{' '}
              {format(new Date(status.pendingRequest.createdAt), 'MMM d, yyyy')}.
            </Text>
            <Pressable
              disabled={cancelMutation.isPending}
              onPress={() => cancelMutation.mutate()}
              className="w-full py-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center active:opacity-80"
            >
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                {cancelMutation.isPending ? 'Cancelling...' : 'Withdraw Application'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View className="gap-4">
            {status?.lastRejection ? (
              <View className="rounded-lg bg-light-error-container/50 dark:bg-dark-error-container/40 p-4 gap-1">
                <View className="flex-row items-center gap-2">
                  <XCircle size={16} color={palette.error} />
                  <Text className="text-sm font-bold text-light-on-error-container dark:text-dark-on-error-container">
                    Previous Request Declined
                  </Text>
                </View>
                <Text className="text-xs text-light-on-error-container dark:text-dark-on-error-container">
                  {status.lastRejection.reason}
                </Text>
              </View>
            ) : null}

            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-4">
              <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Verification Application
              </Text>

              <View className="gap-1.5">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Category
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => {
                    const selected = category === c.value;
                    return (
                      <Pressable
                        key={c.value}
                        onPress={() => setCategory(c.value)}
                        className={`rounded-full px-3 py-1.5 ${
                          selected
                            ? 'bg-light-primary dark:bg-dark-primary'
                            : 'bg-light-surface-container dark:bg-dark-surface-container'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            selected
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {c.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Reason (100–1000 chars)
                  </Text>
                  <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {trimmedLen} / 1000
                  </Text>
                </View>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  textAlignVertical="top"
                  maxLength={1000}
                  placeholder="Describe your public presence, notable works, or community role..."
                  placeholderTextColor={palette.onSurfaceVariant}
                  className="min-h-[112px] rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3.5 py-3 text-xs text-light-on-surface dark:text-dark-on-surface"
                />
              </View>

              <View className="gap-1.5">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Document URL (Optional)
                </Text>
                <TextInput
                  value={documentUrl}
                  onChangeText={setDocumentUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="https://..."
                  placeholderTextColor={palette.onSurfaceVariant}
                  className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3.5 py-2.5 text-xs text-light-on-surface dark:text-dark-on-surface"
                />
              </View>

              <Pressable
                disabled={!canSubmit}
                onPress={() => submitMutation.mutate()}
                className={`w-full py-2.5 rounded-full items-center ${
                  canSubmit
                    ? 'bg-light-primary dark:bg-dark-primary active:opacity-85'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    canSubmit
                      ? 'text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {submitMutation.isPending ? 'Submitting...' : 'Submit Application'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
