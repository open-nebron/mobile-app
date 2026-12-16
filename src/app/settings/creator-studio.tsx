import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, Lock, Mail, TrendingUp } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { profileApi } from '@/lib/profile-api';
import { useProfile } from '@/hooks/useProfile';
import { useAppTheme } from '@/lib/theme';

export default function CreatorStudioSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const { data: profile } = useProfile();
  const [confirmDisableOpen, setConfirmDisableOpen] = React.useState(false);

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) => profileApi.updateProfile({ enableCreatorStudio: enabled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not update Creator Studio.', 'error');
    },
  });

  const handleToggle = (nextVal: boolean) => {
    if (profile?.isPrivate) {
      showToast(
        'Private Account',
        'Creator Studio is unavailable while your account is set to private.',
        'error'
      );
      return;
    }
    if (!nextVal) {
      setConfirmDisableOpen(true);
      return;
    }
    toggleMutation.mutate(true);
  };

  const isPrivate = Boolean(profile?.isPrivate);
  const eligible = isCreatorStudioEligible(profile);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Creator Studio
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 40, gap: 16 }}
      >
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3.5">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1 min-w-0">
              <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Enable Creator Studio
              </Text>
              <Text className="mt-0.5 text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Unlock post &amp; reel analytics, audience retention, and scheduled email reports.
              </Text>
            </View>
            <ToggleSwitch
              value={eligible}
              onValueChange={handleToggle}
              disabled={isPrivate || toggleMutation.isPending}
            />
          </View>

          {isPrivate ? (
            <View className="rounded-md bg-light-surface-container dark:bg-dark-surface-container p-3 flex-row items-center justify-between gap-2.5">
              <View className="flex-row items-start gap-2 flex-1 min-w-0">
                <Lock size={15} color={palette.secondary} style={{ marginTop: 2 }} />
                <Text className="flex-1 text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Blocked while account is{' '}
                  <Text className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Private
                  </Text>
                  . Switch to Public to keep Studio active.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/settings/privacy' as never)}
                className="px-3 py-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high active:opacity-80"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Privacy
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {eligible ? (
          <View className="gap-4">
            <Pressable
              onPress={() => router.push('/analytics' as never)}
              style={{ backgroundColor: shared.storyUnviewed }}
              className="w-full py-3.5 rounded-full flex-row items-center justify-center gap-2 active:opacity-85"
            >
              <BarChart3 size={18} color={palette.onPrimary} />
              <Text className="text-sm font-semibold text-dark-on-primary">
                Open Analytics Dashboard
              </Text>
            </Pressable>

            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3.5">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Included Tools
              </Text>

              <View className="flex-row items-center gap-3">
                <View className="w-9 h-9 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                  <TrendingUp size={17} color={shared.storyUnviewed} />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Reach &amp; Stem Plays
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    7d, 30d, and 90d engagement breakdown
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-3">
                <View className="w-9 h-9 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                  <Mail size={17} color={shared.infoBlue} />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Scheduled Email Reports
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Weekly or monthly digests to your inbox
                  </Text>
                </View>
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <ConfirmModal
        visible={confirmDisableOpen}
        title="Disable Creator Studio?"
        message="Your Creator Studio dashboard will be hidden. Existing public impression history stays preserved if you re-enable later."
        confirmLabel="Disable"
        cancelLabel="Keep Enabled"
        destructive
        onConfirm={() => toggleMutation.mutate(false)}
        onClose={() => setConfirmDisableOpen(false)}
      />
    </Screen>
  );
}
