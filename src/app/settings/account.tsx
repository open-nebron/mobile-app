import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, KeyRound, LogOut, Mail, ShieldCheck } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { authApi } from '@/lib/auth-api';
import { useAuthStore } from '@/stores/auth-store';

export default function AccountSettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = React.useState(false);

  const handleLogout = async () => {
    await authApi.logout();
    router.replace('/(auth)/login' as never);
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Account</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Credentials */}
        <View className="mb-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-3">
          <View className="flex-row items-center gap-2">
            <Mail size={16} color="#71717a" />
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Email Address
            </Text>
          </View>
          <View className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5">
            <Text className="text-sm text-zinc-700 dark:text-zinc-300">
              {user?.email || 'Loading...'}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <ShieldCheck size={14} color="#10b981" />
            <Text className="text-xs text-emerald-500 font-medium">
              Verified with auth-service
            </Text>
          </View>
        </View>

        {/* Password & Security */}
        <View className="mb-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <KeyRound size={16} color="#71717a" />
              <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Password & Security
              </Text>
            </View>
            <View className="rounded-full border border-zinc-300 dark:border-zinc-700 px-2 py-0.5">
              <Text className="text-[10px] font-semibold text-zinc-500">Coming in v2</Text>
            </View>
          </View>
          <Text className="text-xs text-zinc-500 leading-5">
            Self-service password updates will arrive in v2. You can review active sign-in devices under Active Sessions.
          </Text>
          <Button
            variant="outline"
            size="sm"
            title="Manage Active Sessions"
            onPress={() => router.push('/settings/sessions' as never)}
            className="mt-1 self-start"
          />
        </View>

        {/* Session Log Out */}
        <View className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 gap-3">
          <Text className="text-sm font-bold text-red-500">Log Out of Nebron</Text>
          <Text className="text-xs text-zinc-500 leading-5">
            Terminates your current session and clears secure credentials on this device.
          </Text>
          <Pressable
            onPress={() => setConfirmLogoutOpen(true)}
            className="flex-row items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5"
          >
            <LogOut size={15} color="#ffffff" />
            <Text className="text-xs font-semibold text-white">Log Out</Text>
          </Pressable>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={confirmLogoutOpen}
        title="Log Out"
        message="Sign out of Nebron on this device?"
        confirmLabel="Log Out"
        destructive
        onConfirm={() => {
          void handleLogout();
        }}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </Screen>
  );
}
