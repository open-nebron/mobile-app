import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';

export default function VoiceSettingsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const prefsQuery = useQuery({
    queryKey: ['voice-preferences'],
    queryFn: () => spacesApi.getVoicePreferences(),
  });

  const updateMutation = useMutation({
    mutationFn: (patch: { pushToTalk?: boolean; afkAutoMove?: boolean }) =>
      spacesApi.updateVoicePreferences(patch),
    onSuccess: (next) => {
      queryClient.setQueryData(['voice-preferences'], next);
      showToast('Voice preferences saved', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not update voice preferences.', 'error');
    },
  });

  const prefs = prefsQuery.data;

  return (
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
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
          Voice & Audio
        </Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-2" contentContainerStyle={{ paddingBottom: 44 }}>
        {prefsQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
            <View className="flex-row items-center justify-between p-4 gap-3 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40">
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  AFK Auto-Move
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Move to Space AFK channel when idle
                </Text>
              </View>
              <ToggleSwitch
                value={prefs?.afkAutoMove ?? true}
                disabled={updateMutation.isPending}
                onValueChange={(afkAutoMove) => updateMutation.mutate({ afkAutoMove })}
              />
            </View>

            <View className="flex-row items-center justify-between p-4 gap-3">
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Push-to-Talk (Desktop Sync)
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Sync PTT keybind state across desktop & mobile rooms
                </Text>
              </View>
              <ToggleSwitch
                value={Boolean(prefs?.pushToTalk)}
                disabled={updateMutation.isPending}
                onValueChange={(pushToTalk) => updateMutation.mutate({ pushToTalk })}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
