import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BarChart3,
  ChevronRight,
  KeyRound,
  LogOut,
  Palette,
  Server,
  Shield,
  Smartphone,
  UserCog,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { ServerConfigModal } from '@/components/auth/ServerConfigModal';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { authApi } from '@/lib/auth-api';
import { profileApi } from '@/lib/profile-api';
import { useProfile } from '@/hooks/useProfile';
import type { UserTheme } from '@/types';

const THEMES: Array<{ key: UserTheme; label: string }> = [
  { key: 'system', label: 'System' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
];

export default function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const [serverModalOpen, setServerModalOpen] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = React.useState(false);

  const themeMutation = useMutation({
    mutationFn: (theme: UserTheme) => profileApi.updateProfile({ theme }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
    },
  });

  const performResetEncryption = async () => {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const e2eKeys = allKeys.filter(
        (k) => k.startsWith('nebron_e2e_') || k.startsWith('nebron.e2e.')
      );
      if (e2eKeys.length > 0) {
        await AsyncStorage.multiRemove(e2eKeys);
      }
      showToast('Encryption Reset', 'Local encryption state has been cleared.', 'success');
    } catch {
      showToast('Reset Failed', 'Could not clear local key storage.', 'error');
    }
  };

  const performLogout = async () => {
    await authApi.logout();
    router.replace('/(auth)/login');
  };

  const creatorEligible = isCreatorStudioEligible(profile);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Settings</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        {profile ? (
          <Pressable
            onPress={() => router.push('/settings/edit-profile' as never)}
            className="mb-5 flex-row items-center gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5"
          >
            <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="md" />
            <View className="flex-1">
              <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {profile.name || profile.username}
              </Text>
              <Text className="text-xs text-zinc-500">@{profile.username} · Edit profile</Text>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>
        ) : null}

        {/* Appearance */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Appearance
        </Text>
        <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
          <View className="flex-row items-center gap-2 mb-2.5">
            <Palette size={16} color="#71717a" />
            <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Theme</Text>
          </View>
          <View className="flex-row gap-2">
            {THEMES.map((item) => {
              const selected = (profile?.theme || 'system') === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => themeMutation.mutate(item.key)}
                  className={`flex-1 rounded-xl border py-2 items-center ${
                    selected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      selected
                        ? 'text-white dark:text-zinc-900'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Creator Studio & Analytics */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Creator Tools
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <Pressable
            onPress={() => router.push('/settings/creator-studio' as never)}
            className="flex-row items-center justify-between p-3.5"
          >
            <View className="flex-row items-center gap-3 flex-1">
              <BarChart3 size={18} color="#3b82f6" />
              <View className="flex-1">
                <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Creator Studio
                </Text>
                <Text className="text-xs text-zinc-500">
                  {profile?.isPrivate
                    ? 'Disabled automatically for private accounts'
                    : creatorEligible
                      ? 'Enabled · Analytics active'
                      : 'Opt-in to creator insights & overview'}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>

          {creatorEligible ? (
            <Pressable
              onPress={() => router.push('/analytics' as never)}
              className="flex-row items-center justify-between p-3.5 border-t border-zinc-200 dark:border-zinc-800"
            >
              <View className="flex-row items-center gap-3">
                <BarChart3 size={18} color="#10b981" />
                <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Open Analytics Overview
                </Text>
              </View>
              <ChevronRight size={18} color="#71717a" />
            </Pressable>
          ) : null}
        </View>

        {/* Account & Security */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Privacy & Security
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <Pressable
            onPress={() => router.push('/settings/edit-profile' as never)}
            className="flex-row items-center justify-between p-3.5"
          >
            <View className="flex-row items-center gap-3">
              <UserCog size={18} color="#71717a" />
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Edit Profile & Handle
              </Text>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/privacy' as never)}
            className="flex-row items-center justify-between p-3.5 border-t border-zinc-200 dark:border-zinc-800"
          >
            <View className="flex-row items-center gap-3">
              <Shield size={18} color="#71717a" />
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Privacy & Blocked Users
              </Text>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/sessions' as never)}
            className="flex-row items-center justify-between p-3.5 border-t border-zinc-200 dark:border-zinc-800"
          >
            <View className="flex-row items-center gap-3">
              <Smartphone size={18} color="#71717a" />
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Active Sessions
              </Text>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>

          <Pressable
            onPress={() => setConfirmResetOpen(true)}
            className="flex-row items-center justify-between p-3.5 border-t border-zinc-200 dark:border-zinc-800"
          >
            <View className="flex-row items-center gap-3">
              <KeyRound size={18} color="#f59e0b" />
              <View>
                <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Reset Encryption Keys
                </Text>
                <Text className="text-[11px] text-zinc-500">
                  Troubleshoot E2E device identity keys
                </Text>
              </View>
            </View>
          </Pressable>

          <Pressable
            onPress={() => setServerModalOpen(true)}
            className="flex-row items-center justify-between p-3.5 border-t border-zinc-200 dark:border-zinc-800"
          >
            <View className="flex-row items-center gap-3">
              <Server size={18} color="#71717a" />
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Backend Server Connection
              </Text>
            </View>
            <ChevronRight size={18} color="#71717a" />
          </Pressable>
        </View>

        <Pressable
          onPress={() => setConfirmLogoutOpen(true)}
          className="flex-row items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 py-3.5"
        >
          <LogOut size={17} color="#ef4444" />
          <Text className="text-sm font-semibold text-red-500">Log Out</Text>
        </Pressable>
      </ScrollView>

      <ServerConfigModal visible={serverModalOpen} onClose={() => setServerModalOpen(false)} />
      <ConfirmModal
        visible={confirmResetOpen}
        title="Reset Encryption Keys"
        message="Reset local end-to-end encryption keys on this device? New keys will be provisioned on your next private conversation."
        confirmLabel="Reset Keys"
        destructive
        onConfirm={() => {
          void performResetEncryption();
        }}
        onClose={() => setConfirmResetOpen(false)}
      />
      <ConfirmModal
        visible={confirmLogoutOpen}
        title="Log Out"
        message="Sign out of Nebron on this device?"
        confirmLabel="Log Out"
        destructive
        onConfirm={() => {
          void performLogout();
        }}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </Screen>
  );
}
