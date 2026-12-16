import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, Smartphone } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { authApi } from '@/lib/auth-api';
import { useAppTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth-store';

export default function AccountSettingsScreen() {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = React.useState(false);

  const handleLogout = async () => {
    await authApi.logout();
    router.replace('/(auth)/login' as never);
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
          Account & Email
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 44, gap: 16 }}
      >
        {/* Verified Email Address Card */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Email Address
            </Text>
            <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex-row items-center gap-1">
              <CheckCircle2 size={12} color={shared.storyUnviewed} />
              <Text
                style={{ color: shared.storyUnviewed }}
                className="text-[11px] font-mono font-medium"
              >
                Verified
              </Text>
            </View>
          </View>
          <Text className="text-sm font-mono text-light-on-surface dark:text-dark-on-surface">
            {user?.email || 'Loading...'}
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Used for account recovery, login alerts, and scheduled creator reports.
          </Text>
        </View>

        {/* Password & Security Card */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3.5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Password & Security
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Passkey & password rotation
              </Text>
            </View>
            <View className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
              <Text
                style={{ color: palette.secondary }}
                className="text-[11px] font-mono font-medium"
              >
                Coming in v2
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => router.push('/settings/sessions' as never)}
            className="w-full py-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex-row items-center justify-center gap-2 active:opacity-80"
          >
            <Smartphone size={15} color={palette.onSurface} />
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Manage Active Sessions
            </Text>
          </Pressable>
        </View>

        {/* Log Out Card */}
        <View className="rounded-lg bg-light-error-container/35 dark:bg-dark-error-container/35 p-4 gap-2.5">
          <Text className="text-[15px] font-semibold text-light-on-error-container dark:text-dark-on-error-container">
            Log Out of Nebron
          </Text>
          <Text className="text-xs text-light-on-error-container dark:text-dark-on-error-container">
            Signs you out of this device and clears cached session keys.
          </Text>
          <Pressable
            onPress={() => setConfirmLogoutOpen(true)}
            className="mt-1 w-full py-2.5 rounded-full bg-light-error-container dark:bg-dark-error-container items-center active:opacity-80"
          >
            <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
              Log Out
            </Text>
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
