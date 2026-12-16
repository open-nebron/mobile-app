import * as React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { notificationsApi } from '@/lib/notifications-api';
import { registerForPushNotificationsAsync } from '@/lib/push-notifications';
import { useAppTheme } from '@/lib/theme';

const TYPE_TOGGLES = [
  {
    type: 'chat.message.created',
    title: 'Direct & Group Messages',
  },
  {
    type: 'voice.call.ringing',
    title: 'Incoming Voice & Video Calls',
  },
  {
    type: 'core.post.liked',
    title: 'Likes & Comments',
  },
  {
    type: 'core.live.started',
    title: 'Live Streams',
  },
] as const;

export default function NotificationsSettingsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const prefsQuery = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => notificationsApi.getPreferences(),
  });

  const updateMutation = useMutation({
    mutationFn: (patch: Parameters<typeof notificationsApi.updatePreferences>[0]) =>
      notificationsApi.updatePreferences(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['notification-prefs'], updated);
    },
  });

  const prefs = prefsQuery.data ?? {
    userId: '',
    emailDigest: false,
    pushEnabled: true,
    mutedTypes: [],
  };

  const handleTogglePush = async (enabled: boolean) => {
    await updateMutation.mutateAsync({ pushEnabled: enabled });
    if (enabled) {
      const token = await registerForPushNotificationsAsync();
      if (!token) {
        Alert.alert(
          'Permissions needed',
          'Enable notification permissions in system settings to receive push alerts on this device.'
        );
      }
    }
  };

  const handleToggleMutedType = (type: string, enabled: boolean) => {
    const current = new Set(prefs.mutedTypes);
    if (enabled) {
      current.delete(type);
    } else {
      current.add(type);
    }
    updateMutation.mutate({ mutedTypes: Array.from(current) });
  };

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
          Notifications
        </Text>
      </View>

      {prefsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-4 pt-2"
          contentContainerStyle={{ paddingBottom: 44, gap: 18 }}
        >
          {/* Delivery Channels */}
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
            <View className="flex-row items-center justify-between p-4 gap-3">
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Push Notifications
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Instant alerts on this device
                </Text>
              </View>
              <ToggleSwitch
                value={prefs.pushEnabled}
                onValueChange={(next) => {
                  handleTogglePush(next).catch(() => undefined);
                }}
              />
            </View>

            <View className="flex-row items-center justify-between p-4 gap-3 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Email Digests
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Hourly summary for unseen alerts &gt; 24h
                </Text>
              </View>
              <ToggleSwitch
                value={prefs.emailDigest}
                onValueChange={(next) => updateMutation.mutate({ emailDigest: next })}
              />
            </View>
          </View>

          {/* Alert Categories */}
          <View className="gap-1.5">
            <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Alert Categories
            </Text>
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
              {TYPE_TOGGLES.map((opt, idx) => {
                const isEnabled = !prefs.mutedTypes.includes(opt.type);
                return (
                  <View
                    key={opt.type}
                    className={`flex-row items-center justify-between p-4 gap-3 ${
                      idx > 0
                        ? 'border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                        : ''
                    }`}
                  >
                    <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface flex-1">
                      {opt.title}
                    </Text>
                    <ToggleSwitch
                      value={isEnabled}
                      onValueChange={(next) => handleToggleMutedType(opt.type, next)}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
