import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Users, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PresenceStatusIcon } from '@/components/ui/PresenceStatusIcon';
import { useChatPrefsStore } from '@/stores/chat-store';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import type { UserFollowItem } from '@/types';

export function FollowListModal({
  userId,
  kind,
  onClose,
}: {
  userId: string;
  kind: 'followers' | 'following' | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: me } = useProfile();
  const [followOverrides, setFollowOverrides] = React.useState<Map<string, boolean>>(new Map());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const presenceByUser = useChatPrefsStore((s) => s.presenceStatesByUser);
  const myPresenceState = useChatPrefsStore((s) => s.myPresenceState);

  React.useEffect(() => {
    setFollowOverrides(new Map());
  }, [kind, userId]);

  const listQuery = useQuery({
    queryKey: ['profile-follow-list', kind, userId],
    queryFn: () =>
      kind === 'followers'
        ? socialApi.getFollowers(userId, 50)
        : socialApi.getFollowing(userId, 50),
    enabled: Boolean(kind && userId),
  });

  const handleToggleFollow = async (item: UserFollowItem) => {
    if (busyId) return;
    const currentlyFollowing =
      followOverrides.get(item.userId) ?? Boolean(item.isFollowedByViewer);
    setBusyId(item.userId);
    setFollowOverrides((prev) => new Map(prev).set(item.userId, !currentlyFollowing));
    try {
      if (currentlyFollowing) {
        await socialApi.unfollowUser(item.userId);
      } else {
        await socialApi.followUser(item.userId, 'profile');
      }
      void queryClient.invalidateQueries({ queryKey: ['user', userId] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['user-stats'] });
    } catch (err) {
      setFollowOverrides((prev) => new Map(prev).set(item.userId, currentlyFollowing));
      showToast(
        'Action failed',
        err instanceof Error ? err.message : 'Could not update follow state.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible={Boolean(kind)} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="h-[72%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {kind === 'followers' ? 'Followers' : 'Following'}
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          {listQuery.isLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator />
            </View>
          ) : (
            <FlatList
              data={listQuery.data || []}
              keyExtractor={(item) => item.userId}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View className="py-16 items-center gap-2 px-4">
                  <Users size={30} color="#71717a" />
                  <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {kind === 'followers' ? 'No followers yet' : 'Not following anyone'}
                  </Text>
                  <Text className="text-xs text-zinc-500 text-center">
                    {kind === 'followers'
                      ? 'Followers will appear here once people connect.'
                      : 'Accounts followed will appear here.'}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isSelf = me?.userId === item.userId;
                const following =
                  followOverrides.get(item.userId) ?? Boolean(item.isFollowedByViewer);
                return (
                  <View className="flex-row items-center justify-between py-2.5 border-b border-zinc-100 dark:border-zinc-900 gap-3">
                    <Pressable
                      onPress={() => {
                        onClose();
                        router.push(
                          (isSelf ? '/profile' : `/users/${item.userId}`) as never
                        );
                      }}
                      className="flex-row items-center gap-3 flex-1 min-w-0"
                    >
                      <Avatar
                        uri={item.avatarUrl}
                        name={item.name || item.username}
                        size="sm"
                      />
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                            numberOfLines={1}
                          >
                            {item.name || item.username}
                          </Text>
                          {item.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                          <PresenceStatusIcon
                            state={
                              isSelf
                                ? myPresenceState
                                : (presenceByUser[item.userId] ?? 'offline')
                            }
                            size={11}
                          />
                        </View>
                        <Text className="text-xs text-zinc-500" numberOfLines={1}>
                          @{item.username}
                        </Text>
                      </View>
                    </Pressable>

                    {!isSelf ? (
                      <Button
                        size="sm"
                        variant={following ? 'secondary' : 'primary'}
                        title={following ? 'Following' : 'Follow'}
                        disabled={busyId === item.userId}
                        onPress={() => {
                          void handleToggleFollow(item);
                        }}
                      />
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
