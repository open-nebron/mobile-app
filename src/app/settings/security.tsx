import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Lock, ShieldCheck, Smartphone } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useAuthStore } from '@/stores/auth-store';

export default function SecuritySettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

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
            Security & E2EE
          </Text>
          <Text className="text-xs text-zinc-500">Encryption, sessions & account protection</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-5" contentContainerStyle={{ paddingBottom: 40, gap: 18 }}>
        <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-2">
          <View className="flex-row items-center gap-2">
            <ShieldCheck size={18} color="#10b981" />
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              End-to-End Encryption Active
            </Text>
          </View>
          <Text className="text-xs text-zinc-500">
            Signed in as {user?.email || 'Nebron user'}. Private DMs and encrypted Space channels
            use per-device keys stored in hardware-backed SecureStore.
          </Text>
        </View>

        <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
          <Pressable
            onPress={() => router.push('/settings/sessions' as never)}
            className="flex-row items-center justify-between px-4 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70"
          >
            <View className="flex-row items-center gap-3">
              <Smartphone size={17} color="#a1a1aa" />
              <View>
                <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Active Sessions
                </Text>
                <Text className="text-xs text-zinc-500">
                  Review and revoke signed-in devices
                </Text>
              </View>
            </View>
            <ChevronRight size={16} color="#71717a" />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/account' as never)}
            className="flex-row items-center justify-between px-4 py-3.5"
          >
            <View className="flex-row items-center gap-3">
              <Lock size={17} color="#a1a1aa" />
              <View>
                <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Account & Credentials
                </Text>
                <Text className="text-xs text-zinc-500">
                  Email verification & sign-out controls
                </Text>
              </View>
            </View>
            <ChevronRight size={16} color="#71717a" />
          </Pressable>
        </View>
      </ScrollView>
    </Screen>
  );
}
