import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, BarChart3, Lock } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { profileApi } from '@/lib/profile-api';
import { useProfile } from '@/hooks/useProfile';

export default function CreatorStudioSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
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
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Creator Studio</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-5" contentContainerStyle={{ paddingBottom: 40 }}>
        {isPrivate ? (
          <View className="mb-5 flex-row items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <AlertTriangle size={18} color="#f59e0b" />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                Disabled for Private Accounts
              </Text>
              <Text className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-300">
                Your account is currently private. Analytics collection and Creator Studio are
                automatically disabled for private profiles. Switch to a public account in Privacy
                Settings to opt in.
              </Text>
              <Button
                size="sm"
                variant="outline"
                title="Open Privacy Settings"
                className="mt-3 self-start"
                onPress={() => router.push('/settings/privacy' as never)}
              />
            </View>
          </View>
        ) : null}

        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1 mr-3">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10">
              {isPrivate ? <Lock size={18} color="#71717a" /> : <BarChart3 size={18} color="#3b82f6" />}
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Enable Creator Studio
              </Text>
              <Text className="mt-0.5 text-xs text-zinc-500">
                Unlock performance metrics, reach, and top content insights for your public account.
              </Text>
            </View>
          </View>
          <ToggleSwitch
            value={eligible}
            onValueChange={handleToggle}
            disabled={isPrivate || toggleMutation.isPending}
          />
        </View>

        {eligible ? (
          <Button
            className="mt-5"
            title="Open Analytics Dashboard"
            onPress={() => router.push('/analytics' as never)}
          />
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
