import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Mic, Volume2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { spacesApi } from '@/lib/spaces-api';

export default function VoiceSettingsScreen() {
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
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-900">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
        >
          <ArrowLeft size={18} color="#a1a1aa" />
        </Pressable>
        <View>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Voice & Audio
          </Text>
          <Text className="text-xs text-zinc-500">Spaces voice & call preferences</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-5" contentContainerStyle={{ paddingBottom: 40 }}>
        {prefsQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : (
          <View className="gap-4">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Space Voice Channels
            </Text>
            <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
              <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70">
                <View className="flex-row items-center gap-3 flex-1 mr-3">
                  <Volume2 size={17} color="#a1a1aa" />
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      AFK Auto-Move
                    </Text>
                    <Text className="text-xs text-zinc-500 mt-0.5">
                      Allow Spaces to move you to the AFK channel when idle
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={prefs?.afkAutoMove ?? true}
                  disabled={updateMutation.isPending}
                  onValueChange={(afkAutoMove) => updateMutation.mutate({ afkAutoMove })}
                />
              </View>

              <View className="flex-row items-center justify-between px-4 py-3.5">
                <View className="flex-row items-center gap-3 flex-1 mr-3">
                  <Mic size={17} color="#a1a1aa" />
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Push-to-Talk (Desktop Sync)
                    </Text>
                    <Text className="text-xs text-zinc-500 mt-0.5">
                      Sync push-to-talk preference across devices
                    </Text>
                  </View>
                </View>
                <ToggleSwitch
                  value={Boolean(prefs?.pushToTalk)}
                  disabled={updateMutation.isPending}
                  onValueChange={(pushToTalk) => updateMutation.mutate({ pushToTalk })}
                />
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
