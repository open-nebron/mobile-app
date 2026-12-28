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
  Link2,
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
import { useAppTheme } from '@/lib/theme';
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
  const { palette } = useAppTheme();

  return (
    <View>
      {showDivider ? (
        <View className="h-[1px] bg-light-outline-variant/40 dark:bg-dark-outline-variant/40 ml-12" />
      ) : null}
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync().catch(() => undefined);
          entry.onPress();
        }}
        className="flex-row items-center justify-between px-3.5 py-3 active:opacity-70"
      >
        <View className="flex-row items-center gap-3 flex-1 mr-2 min-w-0">
          {entry.icon}
          <Text
            className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface flex-1"
            numberOfLines={1}
          >
            {entry.title}
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          {entry.badge && entry.badge > 0 ? (
            <View className="rounded-full bg-light-secondary-container dark:bg-dark-secondary-container px-2 py-0.5 min-w-[22px] items-center">
              <Text className="text-[11px] font-mono font-semibold text-light-on-secondary-container dark:text-dark-on-secondary-container">
                {entry.badge}
              </Text>
            </View>
          ) : null}

          {entry.pillText ? (
            <View className="rounded-full px-2 py-0.5 bg-light-surface-container dark:bg-dark-surface-container">
              <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {entry.pillText}
              </Text>
            </View>
          ) : null}

          <ChevronRight size={15} color={palette.onSurfaceVariant} />
        </View>
      </Pressable>
    </View>
  );
}

export default function SettingsScreen() {
  const { palette, shared } = useAppTheme();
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
            id: 'connections',
            title: 'Connections',
            subtitle: 'Verified YouTube, GitHub, X, LinkedIn & Facebook badges',
            keywords: 'youtube github twitter x linkedin facebook social oauth connect',
            icon: <Link2 size={18} color={ICON_COLOR} />,
            onPress: () => router.push('/settings/connections' as never),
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
            title: 'Security & Apps',
            subtitle: 'Connected apps & active sessions',
            keywords: 'security apps sessions password',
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
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* Sticky Header + Search Bar */}
      <View className="px-4 pt-2.5 pb-2.5 bg-light-surface dark:bg-dark-surface gap-2.5">
        <View className="flex-row items-center gap-2.5">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            Settings
          </Text>
        </View>

        <View className="flex-row items-center gap-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2">
          <Search size={16} color={palette.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search settings..."
            placeholderTextColor={palette.onSurfaceVariant}
            className="flex-1 text-sm text-light-on-surface dark:text-dark-on-surface py-0"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} className="p-0.5">
              <X size={15} color={palette.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-1"
        contentContainerStyle={{ paddingBottom: 44 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Hero Profile Card */}
        {profile && !normalizedQuery ? (
          <Pressable
            onPress={() => router.push('/settings/edit-profile' as never)}
            className="mb-4 flex-row items-center justify-between gap-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 active:opacity-80"
          >
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <View
                style={{
                  borderRadius: 999,
                  borderWidth: 2,
                  borderColor: activePresenceOption.color,
                  padding: 1,
                }}
              >
                <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="md" />
              </View>
              <View className="flex-1 min-w-0">
                <View className="flex-row items-center gap-1">
                  <Text
                    className="text-base font-bold text-light-on-surface dark:text-dark-on-surface shrink"
                    numberOfLines={1}
                  >
                    {profile.name || profile.username}
                  </Text>
                  {profile.verified ? <BadgeCheck size={15} color={shared.infoBlue} /> : null}
                </View>
                <Text
                  className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  numberOfLines={1}
                >
                  @{profile.username}
                </Text>
                <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Manage profile details
                </Text>
              </View>
            </View>
            <View className="rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-3.5 py-1.5">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Edit
              </Text>
            </View>
          </Pressable>
        ) : null}

        {/* Presence Status Picker */}
        {!normalizedQuery ? (
          <View className="mb-4">
            <Text className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Presence Status
            </Text>
            <View className="flex-row gap-1.5">
              {PRESENCE_OPTIONS.map((opt) => {
                const selected = myPresenceState === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => void handleSelectPresence(opt.key)}
                    className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-full py-1.5 px-2 ${
                      selected
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                    }`}
                  >
                    <View
                      style={{ backgroundColor: opt.color }}
                      className="w-2 h-2 rounded-full"
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        selected
                          ? 'text-light-on-surface dark:text-dark-on-surface'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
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

        {/* Appearance Segmented Switcher */}
        {!normalizedQuery ? (
          <View className="mb-5">
            <Text className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Appearance
            </Text>
            <View className="flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
              {THEMES.map((item) => {
                const selected = (profile?.theme || 'system') === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      void Haptics.selectionAsync().catch(() => undefined);
                      themeMutation.mutate(item.key);
                    }}
                    className={`flex-1 py-1.5 rounded-full items-center ${
                      selected ? 'bg-light-primary dark:bg-dark-primary' : ''
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        selected
                          ? 'text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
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
            <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
              No matching settings
            </Text>
            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Try searching privacy, language, sessions, or verification.
            </Text>
          </View>
        ) : (
          filteredSections.map((section) => (
            <View key={section.title} className="mb-4">
              <Text className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {section.title}
              </Text>
              <View className="overflow-hidden rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low">
                {section.items.map((entry, idx) => (
                  <SettingsRow key={entry.id} entry={entry} showDivider={idx > 0} />
                ))}
              </View>
            </View>
          ))
        )}

        {/* Log Out Pill */}
        <Pressable
          onPress={() => setConfirmLogoutOpen(true)}
          className="mt-2 flex-row items-center justify-center gap-2 rounded-full bg-light-error-container dark:bg-dark-error-container py-3 active:opacity-80"
        >
          <LogOut size={16} color={palette.onErrorContainer} />
          <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
            Log Out
          </Text>
        </Pressable>

        <Text className="mt-3 text-center text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Connected via{' '}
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
