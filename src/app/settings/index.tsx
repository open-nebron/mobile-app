import * as React from 'react';
import { Appearance, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Bookmark,
  CalendarClock,
  ChevronRight,
  Globe,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  Server,
  Shield,
  Smartphone,
  UserCog,
  UserPlus,
  UserX,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { ServerConfigModal } from '@/components/auth/ServerConfigModal';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { authApi } from '@/lib/auth-api';
import { exploreApi } from '@/lib/explore-api';
import { profileApi } from '@/lib/profile-api';
import { useProfile } from '@/hooks/useProfile';
import type { UserTheme } from '@/types';

const THEMES: Array<{ key: UserTheme; label: string }> = [
  { key: 'system', label: 'System' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
];

function SettingsRow({
  icon,
  title,
  subtitle,
  badge,
  topBorder = false,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: number;
  topBorder?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center justify-between p-3.5 ${
        topBorder ? 'border-t border-zinc-200 dark:border-zinc-800' : ''
      }`}
    >
      <View className="flex-row items-center gap-3 flex-1 mr-2">
        {icon}
        <View className="flex-1">
          <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{title}</Text>
          {subtitle ? <Text className="text-[11px] text-zinc-500">{subtitle}</Text> : null}
        </View>
      </View>
      <View className="flex-row items-center gap-2">
        {badge && badge > 0 ? (
          <View className="rounded-full bg-blue-500 px-2 py-0.5 min-w-[20px] items-center">
            <Text className="text-[10px] font-bold text-white">{badge}</Text>
          </View>
        ) : null}
        <ChevronRight size={17} color="#71717a" />
      </View>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const [serverModalOpen, setServerModalOpen] = React.useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = React.useState(false);

  const blockedQuery = useQuery({
    queryKey: ['blocked-users'],
    queryFn: () => profileApi.getBlockedUsers(),
    staleTime: 60_000,
  });

  const requestsQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(30),
    staleTime: 30_000,
  });

  const themeMutation = useMutation({
    mutationFn: (theme: UserTheme) => profileApi.updateProfile({ theme }),
    onSuccess: (_res, theme) => {
      if (typeof Appearance.setColorScheme === 'function') {
        Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
      }
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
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
    router.replace('/(auth)/login' as never);
  };

  const creatorEligible = isCreatorStudioEligible(profile);
  const blockedCount = blockedQuery.data?.length ?? 0;
  const pendingReqCount = requestsQuery.data?.data?.length ?? 0;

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
              <View className="flex-row items-center gap-1">
                <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {profile.name || profile.username}
                </Text>
                {profile.verified ? <BadgeCheck size={14} color="#3b82f6" /> : null}
              </View>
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

        {/* Account & Verification */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Account
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <SettingsRow
            icon={<UserCog size={18} color="#71717a" />}
            title="Profile & Handle"
            subtitle="Avatar, banner, bio, about, website"
            onPress={() => router.push('/settings/edit-profile' as never)}
          />
          <SettingsRow
            topBorder
            icon={<Lock size={18} color="#71717a" />}
            title="Account"
            subtitle="Email, password status & session"
            onPress={() => router.push('/settings/account' as never)}
          />
          <SettingsRow
            topBorder
            icon={<BadgeCheck size={18} color="#3b82f6" />}
            title="Verification"
            subtitle={profile?.verified ? 'Verified account' : 'Apply for verified badge'}
            onPress={() => router.push('/settings/verification' as never)}
          />
          <SettingsRow
            topBorder
            icon={<Bookmark size={18} color="#71717a" />}
            title="Saved Posts & Comments"
            onPress={() => router.push('/saved' as never)}
          />
        </View>

        {/* Preferences */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Preferences
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <SettingsRow
            icon={<Globe size={18} color="#71717a" />}
            title="Language"
            subtitle={`Interface: ${(profile?.language || 'en').toUpperCase()} · Auto-translate`}
            onPress={() => router.push('/settings/language' as never)}
          />
          <SettingsRow
            topBorder
            icon={<Bell size={18} color="#71717a" />}
            title="Notifications"
            subtitle="Alerts, ringtones & preferences"
            onPress={() => router.push('/settings/notifications' as never)}
          />
        </View>

        {/* Privacy & Social */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Privacy & Social
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <SettingsRow
            icon={<Shield size={18} color="#71717a" />}
            title="Privacy"
            subtitle="Private account, DMs, online status, receipts"
            onPress={() => router.push('/settings/privacy' as never)}
          />
          <SettingsRow
            topBorder
            icon={<UserPlus size={18} color="#3b82f6" />}
            title="Follow Requests"
            badge={pendingReqCount}
            onPress={() => router.push('/settings/follow-requests' as never)}
          />
          <SettingsRow
            topBorder
            icon={<UserX size={18} color="#ef4444" />}
            title="Blocked Users"
            badge={blockedCount}
            onPress={() => router.push('/settings/blocked' as never)}
          />
          <SettingsRow
            topBorder
            icon={<Hash size={18} color="#71717a" />}
            title="Followed Hashtags"
            onPress={() => router.push('/settings/followed-hashtags' as never)}
          />
        </View>

        {/* Creator & Analytics */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Creator Tools
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <SettingsRow
            icon={<BarChart3 size={18} color="#3b82f6" />}
            title="Creator Studio"
            subtitle={
              profile?.isPrivate
                ? 'Disabled while private'
                : creatorEligible
                  ? 'Enabled · Analytics active'
                  : 'Opt-in to creator analytics'
            }
            onPress={() => router.push('/settings/creator-studio' as never)}
          />
          <SettingsRow
            topBorder
            icon={<CalendarClock size={18} color="#71717a" />}
            title="Scheduled Reports"
            subtitle="Weekly & monthly analytics emails"
            onPress={() => router.push('/settings/reports' as never)}
          />
          {creatorEligible ? (
            <SettingsRow
              topBorder
              icon={<BarChart3 size={18} color="#10b981" />}
              title="Open Analytics Overview"
              onPress={() => router.push('/analytics' as never)}
            />
          ) : null}
        </View>

        {/* Security & App Connection */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Security & Connection
        </Text>
        <View className="mb-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <SettingsRow
            icon={<Smartphone size={18} color="#71717a" />}
            title="Active Sessions"
            onPress={() => router.push('/settings/sessions' as never)}
          />
          <SettingsRow
            topBorder
            icon={<KeyRound size={18} color="#f59e0b" />}
            title="Reset Encryption Keys"
            subtitle="Clear local E2E device keys"
            onPress={() => setConfirmResetOpen(true)}
          />
          <SettingsRow
            topBorder
            icon={<Server size={18} color="#71717a" />}
            title="Backend Server Connection"
            onPress={() => setServerModalOpen(true)}
          />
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
