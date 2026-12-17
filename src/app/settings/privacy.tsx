import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Info } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { apiRequest } from '@/lib/api-client';
import { useAppTheme } from '@/lib/theme';
import { useProfile } from '@/hooks/useProfile';
import { useChatPrefsStore } from '@/stores/chat-store';
import type { MessageRequestPolicy, PrivacyVisibility, UserProfile } from '@/types';

const POLICIES: Array<{ key: MessageRequestPolicy; label: string }> = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'known', label: 'Following' },
  { key: 'nobody', label: 'Nobody' },
];

const VISIBILITY: PrivacyVisibility[] = ['everyone', 'contacts', 'nobody'];

const PROFILE_PRESENCE_VISIBILITY: Array<{
  key: 'everyone' | 'followers' | 'mutuals' | 'nobody';
  label: string;
}> = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'followers', label: 'People I Follow' },
  { key: 'mutuals', label: 'Mutual Followers' },
  { key: 'nobody', label: 'Nobody' },
];

const STATUS_OPTIONS: Array<{
  key: 'active' | 'away' | 'focus' | 'hidden';
  label: string;
  dotColor: string;
}> = [
  { key: 'active', label: 'Active', dotColor: '#10B981' },
  { key: 'away', label: 'Away', dotColor: '#F97316' },
  { key: 'focus', label: 'Focus', dotColor: '#F43F5E' },
  { key: 'hidden', label: 'Hidden', dotColor: '#52525B' },
];

export default function PrivacySettingsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const [confirmPrivateOpen, setConfirmPrivateOpen] = React.useState(false);
  const myPresenceState = useChatPrefsStore((s) => s.myPresenceState);
  const setMyPresenceState = useChatPrefsStore((s) => s.setMyPresenceState);
  const setMyPresenceOverride = useChatPrefsStore((s) => s.setMyPresenceOverride);
  const [focusAutoReply, setFocusAutoReply] = React.useState('');

  React.useEffect(() => {
    if (profile?.focus_auto_reply !== undefined) {
      setFocusAutoReply(profile.focus_auto_reply ?? '');
    }
  }, [profile?.focus_auto_reply]);

  const privacyQuery = useQuery({
    queryKey: ['privacy', 'me'],
    queryFn: () => profileApi.getPrivacy(),
  });

  const blockedQuery = useQuery({
    queryKey: ['blocked-users'],
    queryFn: () => profileApi.getBlockedUsers(),
  });

  const updateProfileMutation = useMutation({
    mutationFn: (patch: Partial<UserProfile>) => profileApi.updateProfile(patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not save privacy setting.', 'error');
    },
  });

  const handleSelectPresenceStatus = async (
    next: 'active' | 'away' | 'focus' | 'hidden'
  ) => {
    const overrideValue = next === 'active' ? null : next;
    setMyPresenceOverride(overrideValue);
    setMyPresenceState(next);
    try {
      await apiRequest('chat', '/presence/override', {
        method: 'PUT',
        body: JSON.stringify({ state: overrideValue }),
      });
    } catch {
      showToast('Update failed', 'Could not update status.', 'error');
    }
  };

  const updatePrivacyMutation = useMutation({
    mutationFn: profileApi.updatePrivacy,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['privacy', 'me'] });
    },
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) => profileApi.unblockUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
    },
  });

  const handleTogglePrivate = (nextVal: boolean) => {
    if (nextVal && profile?.enableCreatorStudio) {
      setConfirmPrivateOpen(true);
      return;
    }
    updateProfileMutation.mutate({ isPrivate: nextVal });
  };

  const privacy = privacyQuery.data;
  const blocked = blockedQuery.data || [];

  return (
    <Screen keyboardAvoiding edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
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
          Privacy & Activity
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 44, gap: 18 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* PRIVATE ACCOUNT TOGGLE */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Private Account
              </Text>
              <Text className="mt-0.5 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Only approved followers see your posts and reels
              </Text>
            </View>
            <ToggleSwitch
              value={Boolean(profile?.isPrivate)}
              onValueChange={handleTogglePrivate}
              disabled={updateProfileMutation.isPending}
            />
          </View>
          {profile?.enableCreatorStudio ? (
            <View className="rounded-md bg-light-secondary-container/40 dark:bg-dark-secondary-container/35 px-3 py-2 flex-row items-start gap-2">
              <Info size={14} color={palette.secondary} />
              <Text className="text-xs text-light-on-secondary-container dark:text-dark-on-secondary-container flex-1">
                Creator Studio is currently active. Enabling Private Account will pause Creator Studio analytics.
              </Text>
            </View>
          ) : null}
        </View>

        {/* DIRECT MESSAGE REQUESTS */}
        <View className="gap-1.5">
          <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Direct Message Requests
          </Text>
          <View className="flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
            {POLICIES.map((p) => {
              const active = (profile?.messageRequestPolicy || 'everyone') === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => updateProfileMutation.mutate({ messageRequestPolicy: p.key })}
                  className={`flex-1 py-1.5 rounded-full items-center ${
                    active ? 'bg-light-primary dark:bg-dark-primary' : ''
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active
                        ? 'text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* PROFILE ACTIVITY STATUS */}
        <View className="gap-1.5">
          <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Profile Activity Status
          </Text>
          <View className="flex-row flex-wrap justify-between gap-y-2">
            {PROFILE_PRESENCE_VISIBILITY.map((opt) => {
              const active = (profile?.presenceVisibility || 'everyone') === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() =>
                    updateProfileMutation.mutate({ presenceVisibility: opt.key })
                  }
                  className={`w-[48.5%] py-2.5 px-3 rounded-lg ${
                    active
                      ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active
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

        {/* CURRENT STATUS + FOCUS AUTO-REPLY */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-4">
          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Current Status
            </Text>
            <View className="flex-row gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const active = myPresenceState === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => void handleSelectPresenceStatus(opt.key)}
                    className={`flex-1 py-1.5 rounded-full flex-row items-center justify-center gap-1 ${
                      active
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : 'bg-light-surface-container dark:bg-dark-surface-container'
                    }`}
                  >
                    <View
                      style={{ backgroundColor: opt.dotColor }}
                      className="w-2 h-2 rounded-full"
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        active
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

          <View className="gap-1.5">
            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Auto-reply message when in Focus mode
            </Text>
            <View className="flex-row items-center gap-2">
              <TextInput
                value={focusAutoReply}
                onChangeText={setFocusAutoReply}
                placeholder="Auto-reply message when in Focus mode"
                placeholderTextColor={palette.onSurfaceVariant}
                maxLength={300}
                className="flex-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              <Pressable
                disabled={updateProfileMutation.isPending}
                onPress={() => {
                  updateProfileMutation.mutate({
                    focus_auto_reply: focusAutoReply.trim() || null,
                    focus_auto_reply_enabled: Boolean(focusAutoReply.trim()),
                  });
                  showToast('Saved', 'Focus auto-reply updated.', 'success');
                }}
                className="px-4 py-2 rounded-full bg-light-primary dark:bg-dark-primary"
              >
                <Text className="text-xs font-semibold text-light-on-primary dark:text-dark-on-primary">
                  Save
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* ACTIVITY STATUS & READ RECEIPTS */}
        {privacyQuery.isLoading || !privacy ? (
          <ActivityIndicator className="my-6" color={palette.primary} />
        ) : (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-4">
            <View className="gap-1.5">
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                Show Online Status
              </Text>
              <View className="flex-row p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
                {VISIBILITY.map((v) => {
                  const selected = privacy.showOnlineStatus === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => updatePrivacyMutation.mutate({ showOnlineStatus: v })}
                      className={`flex-1 py-1 rounded-full items-center ${
                        selected ? 'bg-light-primary dark:bg-dark-primary' : ''
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          selected
                            ? 'text-light-on-primary dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {v}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="flex-row items-center justify-between pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
              <View className="flex-1 mr-3">
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Send Read Receipts
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Let others see when you've read messages
                </Text>
              </View>
              <ToggleSwitch
                value={privacy.sendReadReceipts}
                onValueChange={(val) => updatePrivacyMutation.mutate({ sendReadReceipts: val })}
              />
            </View>
          </View>
        )}

        {/* BLOCKED ACCOUNTS */}
        <View className="gap-1.5">
          <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Blocked Accounts ({blocked.length})
          </Text>
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
            {blocked.length === 0 ? (
              <Text className="p-4 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                You have not blocked anyone.
              </Text>
            ) : (
              blocked.map((b, idx) => (
                <View
                  key={b.userId}
                  className={`flex-row items-center justify-between px-4 py-2.5 ${
                    idx > 0
                      ? 'border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                      : ''
                  }`}
                >
                  <View className="flex-row items-center gap-2.5 flex-1 mr-2 min-w-0">
                    <Avatar uri={b.avatarUrl} name={b.name || b.username} size="sm" />
                    <View className="flex-1 min-w-0">
                      <Text
                        className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                        numberOfLines={1}
                      >
                        {b.name || b.username}
                      </Text>
                      <Text
                        className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        numberOfLines={1}
                      >
                        @{b.username}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => unblockMutation.mutate(b.userId)}
                    className="px-3 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"
                  >
                    <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Unblock
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={confirmPrivateOpen}
        title="Switch to Private Account?"
        message="Making your account private automatically disables Creator Studio and pauses new impression analytics."
        confirmLabel="Make Private"
        onConfirm={() => updateProfileMutation.mutate({ isPrivate: true })}
        onClose={() => setConfirmPrivateOpen(false)}
      />
    </Screen>
  );
}
