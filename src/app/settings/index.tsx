import * as React from 'react';
import { Appearance, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Bookmark,
  CalendarClock,
  ChevronRight,
  Circle,
  EyeOff,
  Globe,
  HardDrive,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  MinusCircle,
  Monitor,
  Moon,
  Search,
  Server,
  Shield,
  Smartphone,
  Sticker,
  Sun,
  UserCog,
  UserPlus,
  UserX,
  Volume2,
  X,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { ServerConfigModal } from '@/components/auth/ServerConfigModal';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { authApi } from '@/lib/auth-api';
import { chatApi } from '@/lib/chat-api';
import { clearPersistedQueryCache } from '@/lib/query-cache';
import { exploreApi } from '@/lib/explore-api';
import { profileApi } from '@/lib/profile-api';
import { useProfile } from '@/hooks/useProfile';
import { useChatPrefsStore, type SelfPresenceState } from '@/stores/chat-store';
import { useServerStore } from '@/stores/server-store';
import type { UserTheme } from '@/types';

const PRESENCE_OPTIONS: Array<{
  key: SelfPresenceState;
  label: string;
  color: string;
  renderIcon: (color: string) => React.ReactNode;
}> = [
  { key: 'active', label: 'Active', color: '#22c55e', renderIcon: (c) => <Circle size={13} color={c} fill={c} /> },
  { key: 'away', label: 'Away', color: '#eab308', renderIcon: (c) => <Moon size={13} color={c} fill={c} /> },
  { key: 'focus', label: 'Focus', color: '#ef4444', renderIcon: (c) => <MinusCircle size={13} color={c} /> },
  { key: 'hidden', label: 'Hidden', color: '#71717a', renderIcon: (c) => <EyeOff size={13} color={c} /> },
];

const THEMES: Array<{
  key: UserTheme;
  label: string;
  renderIcon: (color: string) => React.ReactNode;
}> = [
  { key: 'system', label: 'System', renderIcon: (c) => <Monitor size={17} color={c} /> },
  { key: 'dark', label: 'Dark', renderIcon: (c) => <Moon size={17} color={c} /> },
  { key: 'light', label: 'Light', renderIcon: (c) => <Sun size={17} color={c} /> },
];

interface SettingsEntry {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: string;
  icon: React.ReactNode;
  badge?: number;
  pillText?: string;
  onPress: () => void;
}

const ICON_COLOR = '#a1a1aa';

function SettingsRow({
  entry,
  showDivider,
}: {
  entry: SettingsEntry;
  showDivider: boolean;
}) {
  return (
    <View>
      {showDivider ? (
        <View className="h-[1px] bg-zinc-100 dark:bg-zinc-800/80 ml-[60px]" />
      ) : null}
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync().catch(() => undefined);
          entry.onPress();
        }}
        className="flex-row items-center justify-between px-3.5 py-3 active:opacity-70"
      >
        <View className="flex-row items-center gap-3 flex-1 mr-2">
          <View className="w-9 h-9 rounded-xl items-center justify-center bg-zinc-100 dark:bg-zinc-800/80">
            {entry.icon}
          </View>
          <View className="flex-1">
            <Text className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
              {entry.title}
            </Text>
            {entry.subtitle ? (
              <Text className="text-[11px] text-zinc-500 mt-0.5" numberOfLines={1}>
                {entry.subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          {entry.badge && entry.badge > 0 ? (
            <View className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-2 py-0.5 min-w-[22px] items-center">
              <Text className="text-[10px] font-bold text-white dark:text-zinc-950">
                {entry.badge}
              </Text>
            </View>
          ) : null}

          {entry.pillText ? (
            <View className="rounded-full px-2.5 py-0.5 bg-zinc-100 dark:bg-zinc-800">
              <Text className="text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
                {entry.pillText}
              </Text>
            </View>
          ) : null}

          <ChevronRight size={16} color="#52525b" />
        </View>
      </Pressable>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const serverConfig = useServerStore((s) => s.config);
  const myPresenceState = useChatPrefsStore((s) => s.myPresenceState);
  const setMyPresenceState = useChatPrefsStore((s) => s.setMyPresenceState);
  const setMyPresenceOverride = useChatPrefsStore((s) => s.setMyPresenceOverride);

  const activePresenceOption =
    PRESENCE_OPTIONS.find((o) => o.key === myPresenceState) ?? PRESENCE_OPTIONS[0];

  const handleSelectPresence = async (next: SelfPresenceState) => {
    void Haptics.selectionAsync().catch(() => undefined);
    const overrideValue = next === 'focus' || next === 'hidden' ? next : null;
    setMyPresenceOverride(overrideValue);
    setMyPresenceState(next);
    try {
      await chatApi.setPresenceOverride(overrideValue);
    } catch {
      // Best-effort sync; WS/AppState continues to manage device state
    }
  };

  const [query, setQuery] = React.useState('');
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
    queryClient.clear();
    await clearPersistedQueryCache();
    router.replace('/(auth)/login' as never);
  };

  const creatorEligible = isCreatorStudioEligible(profile);
  const blockedCount = blockedQuery.data?.length ?? 0;
  const pendingReqCount = requestsQuery.data?.data?.length ?? 0;

  const sections = React.useMemo<Array<{ title: string; items: SettingsEntry[] }>>(
    () => [
      {
        title: 'Account',
        items: [
          {
            id: 'edit-profile',
            title: 'Profile & Handle',
            subtitle: 'Avatar, banner, bio, about & website',
            keywords: 'avatar banner bio name username link',
            icon: <UserCog size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/edit-profile' as never),
          },
          {
            id: 'account',
            title: 'Account & Email',
            subtitle: 'Credentials, password status & session',
            keywords: 'email password signout logout',
            icon: <Lock size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/account' as never),
          },
          {
            id: 'storage',
            title: 'Storage & Quota',
            subtitle: 'Cloud storage usage and chat media quota',
            keywords: 'storage quota drive space mb gb',
            icon: <HardDrive size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/storage' as never),
          },
          {
            id: 'verification',
            title: 'Verification',
            subtitle: profile?.verified ? 'Verified identity badge active' : 'Apply for verified badge',
            keywords: 'badge check blue tick',
            icon: <BadgeCheck size={18} color={ICON_COLOR} />,
            pillText: profile?.verified ? 'Verified' : undefined,
            onPress: () => router.push('/settings/verification' as never),
          },
          {
            id: 'saved',
            title: 'Saved Posts & Comments',
            subtitle: 'Your bookmarked library',
            keywords: 'bookmark saved posts comments',
            icon: <Bookmark size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/saved' as never),
          },
        ],
      },
      {
        title: 'Preferences',
        items: [
          {
            id: 'language',
            title: 'Language & Translation',
            subtitle: 'Interface language & auto-translate',
            keywords: 'translate localization locale',
            icon: <Globe size={18} color={ICON_COLOR} />,
            pillText: (profile?.language || 'en').toUpperCase(),
            onPress: () => router.push('/settings/language' as never),
          },
          {
            id: 'notifications',
            title: 'Notifications',
            subtitle: 'Alerts, ringtones & chat preferences',
            keywords: 'sound alerts push ringtone',
            icon: <Bell size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/notifications' as never),
          },
          {
            id: 'voice',
            title: 'Voice & Audio',
            subtitle: 'AFK auto-move & push-to-talk sync',
            keywords: 'voice audio ptt afk mic',
            icon: <Volume2 size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/voice' as never),
          },
          {
            id: 'stickers',
            title: 'Sticker Packs',
            subtitle: 'Manage custom chat & space stickers',
            keywords: 'stickers emoji packs',
            icon: <Sticker size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/stickers' as never),
          },
          {
            id: 'security',
            title: 'Security & E2EE',
            subtitle: 'Device encryption & active sessions',
            keywords: 'security e2ee encryption password',
            icon: <Lock size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/security' as never),
          },
        ],
      },
      {
        title: 'Privacy & Social',
        items: [
          {
            id: 'find-friends',
            title: 'Find Friends',
            subtitle: 'Match contacts CSV & follow people you know',
            keywords: 'contacts csv invite suggestions friends',
            icon: <UserPlus size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/find-friends' as never),
          },
          {
            id: 'privacy',
            title: 'Privacy & Activity',
            subtitle: 'Account lock, DMs, online status & receipts',
            keywords: 'private dm requests online last seen receipts',
            icon: <Shield size={18} color={ICON_COLOR} />,
            pillText: profile?.isPrivate ? 'Private' : 'Public',
            onPress: () => router.push('/settings/privacy' as never),
          },
          {
            id: 'follow-requests',
            title: 'Follow Requests',
            subtitle: 'Incoming & sent follow requests',
            keywords: 'followers approve pending',
            icon: <UserPlus size={18} color={ICON_COLOR} />,
            badge: pendingReqCount,
            onPress: () => router.push('/settings/follow-requests' as never),
          },
          {
            id: 'blocked',
            title: 'Blocked Users',
            subtitle: 'Manage restricted contacts',
            keywords: 'block unblock mute',
            icon: <UserX size={18} color={ICON_COLOR} />,
            badge: blockedCount,
            onPress: () => router.push('/settings/blocked' as never),
          },
          {
            id: 'followed-hashtags',
            title: 'Followed Hashtags',
            subtitle: 'Topics in your Following tags feed',
            keywords: 'tags hashtags topics',
            icon: <Hash size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/followed-hashtags' as never),
          },
        ],
      },
      {
        title: 'Creator Tools',
        items: [
          {
            id: 'creator-studio',
            title: 'Creator Studio',
            subtitle: profile?.isPrivate
              ? 'Disabled while account is private'
              : 'Opt-in to post, reel & audience insights',
            keywords: 'analytics studio creator',
            icon: <BarChart3 size={18} color={ICON_COLOR} />,
            pillText: creatorEligible ? 'Active' : undefined,
            onPress: () => router.push('/settings/creator-studio' as never),
          },
          {
            id: 'reports',
            title: 'Scheduled Reports',
            subtitle: 'Weekly & monthly analytics emails',
            keywords: 'email csv pdf export schedule',
            icon: <CalendarClock size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/reports' as never),
          },
          ...(creatorEligible
            ? [
                {
                  id: 'analytics',
                  title: 'Analytics Overview',
                  subtitle: 'Views, reach & engagement dashboard',
                  keywords: 'insights dashboard stats',
                  icon: <BarChart3 size={18} color={ICON_COLOR} />,
                  onPress: () => router.push('/analytics' as never),
                },
              ]
            : []),
        ],
      },
      {
        title: 'Security & Connection',
        items: [
          {
            id: 'sessions',
            title: 'Active Sessions',
            subtitle: 'Review & revoke signed-in devices',
            keywords: 'devices tokens signout',
            icon: <Smartphone size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/sessions' as never),
          },
          {
            id: 'reset-keys',
            title: 'Reset Encryption Keys',
            subtitle: 'Re-provision local E2E identity keys',
            keywords: 'e2ee signal crypto',
            icon: <KeyRound size={18} color={ICON_COLOR} />,
            onPress: () => setConfirmResetOpen(true),
          },
          {
            id: 'server',
            title: 'Backend Server Connection',
            subtitle:
              serverConfig.mode === 'gateway'
                ? serverConfig.gatewayUrl
                : `${serverConfig.directHost} (Direct)`,
            keywords: 'tunnel host gateway url',
            icon: <Server size={18} color={ICON_COLOR} />,
            onPress: () => setServerModalOpen(true),
          },
        ],
      },
    ],
    [
      blockedCount,
      creatorEligible,
      pendingReqCount,
      profile?.isPrivate,
      profile?.language,
      profile?.verified,
      router,
      serverConfig.directHost,
      serverConfig.gatewayUrl,
      serverConfig.mode,
    ]
  );

  const normalizedQuery = query.trim().toLowerCase();
  const filteredSections = React.useMemo(() => {
    if (!normalizedQuery) return sections;
    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.title.toLowerCase().includes(normalizedQuery) ||
            (item.subtitle || '').toLowerCase().includes(normalizedQuery) ||
            (item.keywords || '').toLowerCase().includes(normalizedQuery)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [normalizedQuery, sections]);

  return (
    <Screen edges={['top', 'bottom']}>
      {/* Clean Header */}
      <View className="flex-row items-center gap-3 px-4 py-3 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1.5 rounded-full">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Settings</Text>
          <Text className="text-[11px] text-zinc-500">Account, privacy & preferences</Text>
        </View>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-3.5"
        contentContainerStyle={{ paddingBottom: 44 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Quick Search Bar */}
        <View className="mb-4 flex-row items-center gap-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5">
          <Search size={16} color="#71717a" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search settings..."
            placeholderTextColor="#71717a"
            className="flex-1 text-sm text-zinc-900 dark:text-zinc-100 py-0"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} className="p-0.5">
              <X size={15} color="#71717a" />
            </Pressable>
          ) : null}
        </View>

        {/* Hero Profile Card */}
        {profile && !normalizedQuery ? (
          <Pressable
            onPress={() => router.push('/settings/edit-profile' as never)}
            className="mb-5 flex-row items-center gap-3.5 rounded-3xl bg-zinc-100/80 dark:bg-zinc-900 p-4 active:opacity-80"
          >
            <View
              style={{
                borderRadius: 999,
                borderWidth: 2,
                borderColor: activePresenceOption.color,
                padding: 2,
              }}
            >
              <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="lg" />
            </View>
            <View className="flex-1 min-w-0">
              <View className="flex-row items-center gap-1.5">
                <Text
                  className="text-base font-bold text-zinc-900 dark:text-zinc-100 shrink"
                  numberOfLines={1}
                >
                  {profile.name || profile.username}
                </Text>
                {profile.verified ? <BadgeCheck size={15} color="#a1a1aa" /> : null}
              </View>
              <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
                @{profile.username}
              </Text>
              <Text className="text-[11px] font-medium text-zinc-400 mt-1">
                Manage profile details
              </Text>
            </View>
            <View className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5">
              <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Edit</Text>
            </View>
          </Pressable>
        ) : null}

        {/* Presence Status Picker */}
        {!normalizedQuery || 'status active away focus hidden presence'.includes(normalizedQuery) ? (
          <View className="mb-5">
            <Text className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Status
            </Text>
            <View className="flex-row gap-2">
              {PRESENCE_OPTIONS.map((opt) => {
                const selected = myPresenceState === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => void handleSelectPresence(opt.key)}
                    className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2.5 border ${
                      selected
                        ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                        : 'bg-zinc-100/80 dark:bg-zinc-900 border-transparent'
                    }`}
                  >
                    {opt.renderIcon(opt.color)}
                    <Text
                      className={`text-xs font-semibold ${
                        selected
                          ? 'text-white dark:text-zinc-950'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Visual Theme Selector */}
        {!normalizedQuery || 'appearance theme dark light system'.includes(normalizedQuery) ? (
          <View className="mb-5">
            <Text className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Appearance
            </Text>
            <View className="flex-row gap-2.5">
              {THEMES.map((item) => {
                const selected = (profile?.theme || 'system') === item.key;
                const iconColor = selected ? '#f4f4f5' : '#71717a';
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => undefined);
                      themeMutation.mutate(item.key);
                    }}
                    className={`flex-1 rounded-2xl p-3 items-center gap-2 ${
                      selected
                        ? 'bg-zinc-200 dark:bg-zinc-800'
                        : 'bg-zinc-100/80 dark:bg-zinc-900'
                    }`}
                  >
                    <View
                      className={`w-9 h-9 rounded-full items-center justify-center ${
                        selected ? 'bg-zinc-900 dark:bg-zinc-700' : 'bg-zinc-100 dark:bg-zinc-800/80'
                      }`}
                    >
                      {item.renderIcon(iconColor)}
                    </View>
                    <Text
                      className={`text-xs font-semibold ${
                        selected ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Grouped Sections */}
        {filteredSections.length === 0 ? (
          <View className="py-12 items-center gap-1.5">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              No matching settings
            </Text>
            <Text className="text-xs text-zinc-500">
              Try searching privacy, language, sessions, or verification.
            </Text>
          </View>
        ) : (
          filteredSections.map((section) => (
            <View key={section.title} className="mb-5">
              <Text className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {section.title}
              </Text>
              <View className="overflow-hidden rounded-2xl bg-zinc-100/80 dark:bg-zinc-900">
                {section.items.map((entry, idx) => (
                  <SettingsRow key={entry.id} entry={entry} showDivider={idx > 0} />
                ))}
              </View>
            </View>
          ))
        )}

        {/* Log Out Button */}
        <Pressable
          onPress={() => setConfirmLogoutOpen(true)}
          className="mt-1 flex-row items-center justify-center gap-2 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 py-3.5 active:opacity-80"
        >
          <LogOut size={17} color="#ef4444" />
          <Text className="text-sm font-semibold text-red-500">Log Out</Text>
        </Pressable>

        <Text className="mt-4 text-center text-[11px] text-zinc-500">
          Nebron Mobile · Connected via{' '}
          {serverConfig.mode === 'gateway' ? 'Tunnel Gateway' : serverConfig.directHost}
        </Text>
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
