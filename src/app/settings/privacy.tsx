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
import { ArrowLeft } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { apiRequest } from '@/lib/api-client';
import { useProfile } from '@/hooks/useProfile';
import { useChatPrefsStore } from '@/stores/chat-store';
import { PresenceStatusIcon } from '@/components/ui/PresenceStatusIcon';
import type { MessageRequestPolicy, PrivacyVisibility, UserProfile } from '@/types';

const POLICIES: Array<{ key: MessageRequestPolicy; label: string }> = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'known', label: 'People you follow' },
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
}> = [
  { key: 'active', label: 'Active' },
  { key: 'away', label: 'Away' },
  { key: 'focus', label: 'Focus (No notifications)' },
  { key: 'hidden', label: 'Hidden (Appear offline)' },
];

export default function PrivacySettingsScreen() {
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
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Privacy</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Account Privacy */}
        <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex-row items-center justify-between">
          <View className="flex-1 mr-3">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Private Account
            </Text>
            <Text className="mt-0.5 text-xs text-zinc-500">
              Only approved followers can see your posts. Creator Studio stays disabled while private.
            </Text>
          </View>
          <ToggleSwitch
            value={Boolean(profile?.isPrivate)}
            onValueChange={handleTogglePrivate}
            disabled={updateProfileMutation.isPending}
          />
        </View>

        {/* Message Requests */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Direct Message Requests
        </Text>
        <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
          {POLICIES.map((p) => {
            const active = (profile?.messageRequestPolicy || 'everyone') === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => updateProfileMutation.mutate({ messageRequestPolicy: p.key })}
                className="flex-row items-center justify-between rounded-xl px-3 py-2.5"
              >
                <Text className="text-sm text-zinc-900 dark:text-zinc-100">{p.label}</Text>
                <View
                  className={`h-4 w-4 rounded-full border-2 ${
                    active
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-400'
                  }`}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Profile Activity Status & Current Status */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Profile Activity Status
        </Text>
        <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2">
          {PROFILE_PRESENCE_VISIBILITY.map((opt) => {
            const active = (profile?.presenceVisibility || 'everyone') === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() =>
                  updateProfileMutation.mutate({ presenceVisibility: opt.key })
                }
                className="flex-row items-center justify-between rounded-xl px-3 py-2.5"
              >
                <Text className="text-sm text-zinc-900 dark:text-zinc-100">{opt.label}</Text>
                <View
                  className={`h-4 w-4 rounded-full border-2 ${
                    active
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-400'
                  }`}
                />
              </Pressable>
            );
          })}

          <View className="border-t border-zinc-200 dark:border-zinc-800 mt-1 pt-2 px-1">
            <Text className="text-xs font-medium text-zinc-500 px-2 mb-1">
              Current Status
            </Text>
            {STATUS_OPTIONS.map((opt) => {
              const active = myPresenceState === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => void handleSelectPresenceStatus(opt.key)}
                  className="flex-row items-center justify-between rounded-xl px-3 py-2"
                >
                  <View className="flex-row items-center gap-2">
                    <PresenceStatusIcon state={opt.key} size={13} />
                    <Text className="text-sm text-zinc-900 dark:text-zinc-100">
                      {opt.label}
                    </Text>
                  </View>
                  <View
                    className={`h-4 w-4 rounded-full border-2 ${
                      active
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                        : 'border-zinc-400'
                    }`}
                  />
                </Pressable>
              );
            })}
          </View>

          <View className="border-t border-zinc-200 dark:border-zinc-800 mt-2 pt-3 px-2 pb-1">
            <Text className="text-xs font-medium text-zinc-500 mb-1.5">
              Auto-reply message when in Focus mode
            </Text>
            <View className="flex-row items-center gap-2">
              <TextInput
                value={focusAutoReply}
                onChangeText={setFocusAutoReply}
                placeholder="Auto-reply message when in Focus mode"
                placeholderTextColor="#71717a"
                maxLength={300}
                className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              />
              <Button
                size="sm"
                title="Save"
                disabled={updateProfileMutation.isPending}
                onPress={() => {
                  updateProfileMutation.mutate({
                    focus_auto_reply: focusAutoReply.trim() || null,
                    focus_auto_reply_enabled: Boolean(focusAutoReply.trim()),
                  });
                  showToast('Saved', 'Focus auto-reply updated.', 'success');
                }}
              />
            </View>
          </View>
        </View>

        {/* Presence & Receipts */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Activity Status
        </Text>
        {privacyQuery.isLoading || !privacy ? (
          <ActivityIndicator className="my-6" />
        ) : (
          <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-4">
            <View>
              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                Show Online Status
              </Text>
              <View className="flex-row gap-2">
                {VISIBILITY.map((v) => {
                  const selected = privacy.showOnlineStatus === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => updatePrivacyMutation.mutate({ showOnlineStatus: v })}
                      className={`flex-1 rounded-xl border py-1.5 items-center ${
                        selected
                          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-medium capitalize ${
                          selected
                            ? 'text-white dark:text-zinc-900'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {v}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="flex-row items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <Text className="text-sm text-zinc-900 dark:text-zinc-100">Send Read Receipts</Text>
              <ToggleSwitch
                value={privacy.sendReadReceipts}
                onValueChange={(val) => updatePrivacyMutation.mutate({ sendReadReceipts: val })}
              />
            </View>
          </View>
        )}

        {/* Blocked Users */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Blocked Accounts ({blocked.length})
        </Text>
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {blocked.length === 0 ? (
            <Text className="p-4 text-xs text-zinc-500">You have not blocked anyone.</Text>
          ) : (
            blocked.map((b, idx) => (
              <View
                key={b.userId}
                className={`flex-row items-center justify-between p-3.5 ${
                  idx > 0 ? 'border-t border-zinc-200 dark:border-zinc-800' : ''
                }`}
              >
                <View className="flex-row items-center gap-3 flex-1 mr-2">
                  <Avatar uri={b.avatarUrl} name={b.name || b.username} size="sm" />
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {b.name || b.username}
                    </Text>
                    <Text className="text-xs text-zinc-500">@{b.username}</Text>
                  </View>
                </View>
                <Button
                  size="sm"
                  variant="outline"
                  title="Unblock"
                  onPress={() => unblockMutation.mutate(b.userId)}
                />
              </View>
            ))
          )}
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
