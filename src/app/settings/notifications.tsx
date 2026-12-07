import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Bell, MessageSquare, PhoneCall, Users, Volume2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';

const OPTIONS = [
  {
    title: 'Message Notifications',
    description: 'Receive alerts when new direct messages arrive',
    icon: MessageSquare,
    defaultChecked: true,
  },
  {
    title: 'Incoming Call Ringtone',
    description: 'Play ringtone audio for incoming voice calls',
    icon: PhoneCall,
    defaultChecked: true,
  },
  {
    title: 'Group Chat Mentions',
    description: 'Only notify when explicitly mentioned in groups',
    icon: Users,
    defaultChecked: false,
  },
  {
    title: 'In-App Sound Effects',
    description: 'Play subtle sounds when sending messages',
    icon: Volume2,
    defaultChecked: true,
  },
] as const;

export default function NotificationsSettingsScreen() {
  const router = useRouter();

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Notifications</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="mb-5 rounded-2xl border border-blue-500/30 bg-blue-500/10 p-4 flex-row gap-3">
          <Bell size={18} color="#3b82f6" />
          <View className="flex-1 gap-1">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Notification Preferences (Coming in v2)
            </Text>
            <Text className="text-xs text-zinc-600 dark:text-zinc-300 leading-5">
              Granular push notification and alert sound toggles will sync across devices when v2 push notifications launch.
            </Text>
          </View>
        </View>

        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden opacity-75">
          {OPTIONS.map((opt, idx) => {
            const Icon = opt.icon;
            return (
              <View
                key={opt.title}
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
                <ToggleSwitch value={opt.defaultChecked} onValueChange={() => undefined} disabled />
              </View>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}
