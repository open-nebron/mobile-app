import * as React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bell, Mail, MessageSquare, PhoneCall, Radio, Heart } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { notificationsApi } from '@/lib/notifications-api';
import { registerForPushNotificationsAsync } from '@/lib/push-notifications';

const TYPE_TOGGLES = [
  {
    type: 'chat.message.created',
    title: 'Direct & Group Messages',
    description: 'Notify when new chat messages arrive',
    icon: MessageSquare,
  },
  {
    type: 'voice.call.ringing',
    title: 'Incoming Voice & Video Calls',
    description: 'Ring and push alert for incoming calls',
    icon: PhoneCall,
  },
  {
    type: 'core.post.liked',
    title: 'Likes & Comments',
    description: 'Activity alerts on your posts and reels',
    icon: Heart,
  },
  {
    type: 'core.live.started',
    title: 'Live Streams',
    description: 'Alerts when creators you follow go live',
    icon: Radio,
  },
] as const;

export default function NotificationsSettingsScreen() {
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
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Notifications</Text>
      </View>

      {prefsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden mb-5">
            <View className="flex-row items-center justify-between p-4 gap-3">
              <View className="flex-row items-center gap-3 flex-1">
                <Bell size={18} color="#3b82f6" />
                <View className="flex-1">
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Push Notifications
                  </Text>
                  <Text className="text-xs text-zinc-500 mt-0.5">
                    Receive alerts on this device when the app is in background or closed
                  </Text>
                </View>
              </View>
              <ToggleSwitch
                value={prefs.pushEnabled}
                onValueChange={(next) => {
                  handleTogglePush(next).catch(() => undefined);
                }}
              />
            </View>

            <View className="flex-row items-center justify-between p-4 gap-3 border-t border-zinc-200 dark:border-zinc-800">
              <View className="flex-row items-center gap-3 flex-1">
                <Mail size={18} color="#71717a" />
                <View className="flex-1">
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Email Digests
                  </Text>
                  <Text className="text-xs text-zinc-500 mt-0.5">
                    Hourly summary if unread notifications stay unseen over 24 hours
                  </Text>
                </View>
              </View>
              <ToggleSwitch
                value={prefs.emailDigest}
                onValueChange={(next) => updateMutation.mutate({ emailDigest: next })}
              />
            </View>
          </View>

          <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-1 mb-2">
            Categories
          </Text>
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            {TYPE_TOGGLES.map((opt, idx) => {
              const Icon = opt.icon;
              const isEnabled = !prefs.mutedTypes.includes(opt.type);
              return (
                <View
                  key={opt.type}
                  className={`flex-row items-center justify-between p-4 gap-3 ${
                    idx > 0 ? 'border-t border-zinc-200 dark:border-zinc-800' : ''
                  }`}
                >
                  <View className="flex-row items-center gap-3 flex-1">
                    <Icon size={18} color="#71717a" />
                    <View className="flex-1">
                      <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {opt.title}
                      </Text>
                      <Text className="text-xs text-zinc-500 mt-0.5">{opt.description}</Text>
                    </View>
                  </View>
                  <ToggleSwitch
                    value={isEnabled}
                    onValueChange={(next) => handleToggleMutedType(opt.type, next)}
                  />
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
