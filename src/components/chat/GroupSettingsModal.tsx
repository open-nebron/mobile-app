import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Crown,
  Link2,
  Share2,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import {
  ActionSheetModal,
  ConfirmModal,
  type CustomSheetAction,
} from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { chatApi } from '@/lib/chat-api';
import type { ShareTarget } from '@/lib/share-utils';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Conversation, ConversationMember, UserFollowItem } from '@/types';

interface GroupSettingsModalProps {
  visible: boolean;
  conversation: Conversation;
  onLeftGroup: () => void;
  onClose: () => void;
}

export function GroupSettingsModal({
  visible,
  conversation,
  onLeftGroup,
  onClose,
}: GroupSettingsModalProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const [tab, setTab] = React.useState<'members' | 'invites' | 'add'>('members');
  const [groupName, setGroupName] = React.useState(conversation.name || 'Group Chat');
  const [userSearch, setUserSearch] = React.useState('');
  const [selectedAdd, setSelectedAdd] = React.useState<UserFollowItem[]>([]);
  const [actionMember, setActionMember] = React.useState<ConversationMember | null>(null);
  const [leaveConfirm, setLeaveConfirm] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

  React.useEffect(() => {
    if (visible) {
      setGroupName(conversation.name || 'Group Chat');
    }
  }, [visible, conversation.name]);

  const membersQuery = useQuery({
    queryKey: ['chat-members', conversation.id],
    queryFn: () => chatApi.listMembers(conversation.id, { limit: 100 }),
    enabled: visible,
  });

  const invitesQuery = useQuery({
    queryKey: ['chat-invites', conversation.id],
    queryFn: () => chatApi.listInvites(conversation.id),
    enabled: visible && tab === 'invites',
  });

  const userSearchQuery = useQuery({
    queryKey: ['group-add-search', userSearch],
    queryFn: () => socialApi.searchUsers(userSearch, 15),
    enabled: visible && tab === 'add' && userSearch.trim().length > 0,
  });

  const members = membersQuery.data?.data || [];
  const currentMember = members.find((m) => m.userId === profile?.userId);
  const isOwner =
    conversation.ownerId === profile?.userId || currentMember?.role === 'owner';
  const canManage = isOwner || currentMember?.role === 'admin';

  const renameMutation = useMutation({
    mutationFn: () => chatApi.renameGroup(conversation.id, groupName.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast('Group renamed', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Rename failed', err.message || 'Could not rename group', 'error');
    },
  });

  const addMutation = useMutation({
    mutationFn: () =>
      chatApi.addMembers(
        conversation.id,
        selectedAdd.map((u) => u.userId)
      ),
    onSuccess: () => {
      setSelectedAdd([]);
      setUserSearch('');
      setTab('members');
      queryClient.invalidateQueries({ queryKey: ['chat-members', conversation.id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast('Members added', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Add failed', err.message || 'Could not add members', 'error');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => chatApi.removeMember(conversation.id, userId),
    onSuccess: (_, userId) => {
      queryClient.invalidateQueries({ queryKey: ['chat-members', conversation.id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (userId === profile?.userId) {
        onClose();
        onLeftGroup();
        showToast('Left group');
      } else {
        showToast('Member removed');
      }
    },
    onError: (err: Error) => {
      showToast('Failed', err.message || 'Action failed', 'error');
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: () => chatApi.createInvite(conversation.id, { expiresInHours: 168 }),
    onSuccess: (inv) => {
      queryClient.invalidateQueries({ queryKey: ['chat-invites', conversation.id] });
      setShareTarget({
        kind: 'group_invite',
        conversationId: conversation.id,
        groupName: conversation.name || 'Group Chat',
        code: inv.code,
        url: inv.url,
      });
    },
    onError: (err: Error) => {
      showToast('Invite failed', err.message || 'Could not create invite', 'error');
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (code: string) => chatApi.revokeInvite(conversation.id, code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-invites', conversation.id] });
      showToast('Invite revoked');
    },
  });

  const memberActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!actionMember || actionMember.userId === profile?.userId) return [];
    const out: CustomSheetAction[] = [];
    if (isOwner && actionMember.role !== 'owner') {
      const nextRole = actionMember.role === 'admin' ? 'member' : 'admin';
      out.push({
        label: actionMember.role === 'admin' ? 'Demote to Member' : 'Make Admin',
        icon: <Shield size={16} color="#71717a" />,
        onPress: () => {
          chatApi
            .updateMemberRole(conversation.id, actionMember.userId, nextRole)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['chat-members', conversation.id] });
              showToast('Role updated', `Set to ${nextRole}`, 'success');
            })
            .catch((e: Error) => showToast('Role update failed', e.message, 'error'));
        },
      });
    }
    if (canManage && actionMember.role !== 'owner') {
      out.push({
        label: 'Remove from group',
        destructive: true,
        icon: <UserMinus size={16} color="#ef4444" />,
        onPress: () => removeMutation.mutate(actionMember.userId),
      });
    }
    return out;
  }, [actionMember, canManage, conversation.id, isOwner, profile?.userId, queryClient, removeMutation, showToast]);

  const existingIds = new Set(members.map((m) => m.userId));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="bg-zinc-50 dark:bg-zinc-950">
        <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Group Settings
          </Text>
          <Pressable onPress={onClose} className="p-1">
            <X size={20} color="#71717a" />
          </Pressable>
        </View>

        {canManage && (
          <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-2">
            <View className="flex-1">
              <Input
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Group name..."
              />
            </View>
            <Button
              title={renameMutation.isPending ? 'Saving...' : 'Rename'}
              size="sm"
              disabled={
                !groupName.trim() ||
                groupName.trim() === (conversation.name || '') ||
                renameMutation.isPending
              }
              onPress={() => renameMutation.mutate()}
            />
          </View>
        )}

        <View className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex-row gap-2">
          {([
            { key: 'members', label: `Members (${members.length})` },
            ...(canManage ? [{ key: 'add', label: 'Add Members' }] : []),
            ...(canManage ? [{ key: 'invites', label: 'Invite Links' }] : []),
          ] as const).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key as 'members' | 'invites' | 'add')}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'members' && (
          <View className="flex-1">
            {membersQuery.isLoading ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : (
              <FlatList
                data={members}
                keyExtractor={(m) => m.userId}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerClassName="p-4 gap-2"
                renderItem={({ item }) => {
                  const name = item.profile?.name || item.profile?.username || 'Member';
                  const manageable =
                    canManage &&
                    item.userId !== profile?.userId &&
                    item.role !== 'owner';
                  return (
                    <Pressable
                      onPress={() => manageable && setActionMember(item)}
                      className="flex-row items-center justify-between py-2 border-b border-zinc-200 dark:border-zinc-800"
                    >
                      <View className="flex-row items-center gap-3 flex-1 min-w-0">
                        <Avatar uri={item.profile?.avatarUrl} name={name} size="sm" />
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                            numberOfLines={1}
                          >
                            {name}
                            {item.userId === profile?.userId ? ' (You)' : ''}
                          </Text>
                          {item.profile?.username && (
                            <Text className="text-xs text-zinc-500">
                              @{item.profile.username}
                            </Text>
                          )}
                        </View>
                      </View>
                      <View className="flex-row items-center gap-1.5">
                        {item.role === 'owner' && <Crown size={14} color="#f59e0b" />}
                        <Text className="text-xs font-medium capitalize text-zinc-500">
                          {item.role}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        )}

        {tab === 'add' && (
          <View className="flex-1 p-4 gap-3">
            <Input
              placeholder="Search users by name or @username..."
              value={userSearch}
              onChangeText={setUserSearch}
              autoCapitalize="none"
            />
            <FlatList
              data={(userSearchQuery.data || []).filter((u) => !existingIds.has(u.userId))}
              keyExtractor={(u) => u.userId}
              renderItem={({ item }) => {
                const picked = selectedAdd.some((u) => u.userId === item.userId);
                return (
                  <Pressable
                    onPress={() =>
                      setSelectedAdd((prev) =>
                        picked
                          ? prev.filter((u) => u.userId !== item.userId)
                          : [...prev, item]
                      )
                    }
                    className="flex-row items-center justify-between py-2.5 border-b border-zinc-200 dark:border-zinc-800"
                  >
                    <View className="flex-row items-center gap-3">
                      <Avatar
                        uri={item.avatarUrl}
                        name={item.name || item.username}
                        size="sm"
                      />
                      <View>
                        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.name || item.username}
                        </Text>
                        <Text className="text-xs text-zinc-500">@{item.username}</Text>
                      </View>
                    </View>
                    {picked ? <Check size={16} color="#10b981" /> : <UserPlus size={16} color="#71717a" />}
                  </Pressable>
                );
              }}
            />
            <Button
              title={`Add Selected (${selectedAdd.length})`}
              disabled={selectedAdd.length === 0 || addMutation.isPending}
              loading={addMutation.isPending}
              onPress={() => addMutation.mutate()}
            />
          </View>
        )}

        {tab === 'invites' && (
          <View className="flex-1 p-4 gap-3">
            <Button
              title={createInviteMutation.isPending ? 'Creating...' : '+ Create Invite Link'}
              onPress={() => createInviteMutation.mutate()}
              disabled={createInviteMutation.isPending}
            />
            {invitesQuery.isLoading ? (
              <View className="py-12 items-center">
                <ActivityIndicator size="small" color="#71717a" />
              </View>
            ) : (
              <FlatList
                data={invitesQuery.data || []}
                keyExtractor={(inv) => inv.code}
                ListEmptyComponent={
                  <Text className="text-xs text-zinc-500 text-center py-8">
                    No active invite links yet.
                  </Text>
                }
                renderItem={({ item }) => (
                  <View className="flex-row items-center justify-between py-2.5 border-b border-zinc-200 dark:border-zinc-800 gap-2">
                    <View className="flex-1 min-w-0">
                      <View className="flex-row items-center gap-1.5">
                        <Link2 size={14} color="#71717a" />
                        <Text className="text-sm font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.code}
                        </Text>
                      </View>
                      <Text className="text-xs text-zinc-500">
                        Uses: {item.uses}
                        {item.maxUses ? `/${item.maxUses}` : ''}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setShareTarget({
                          kind: 'group_invite',
                          conversationId: conversation.id,
                          groupName: conversation.name || 'Group Chat',
                          code: item.code,
                          url: item.url,
                        });
                      }}
                      className="p-2"
                    >
                      <Share2 size={16} color="#71717a" />
                    </Pressable>
                    <Pressable
                      onPress={() => revokeInviteMutation.mutate(item.code)}
                      className="p-2"
                    >
                      <Trash2 size={16} color="#ef4444" />
                    </Pressable>
                  </View>
                )}
              />
            )}
          </View>
        )}

        <View className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <Button
            variant="destructive"
            title="Leave Group"
            onPress={() => setLeaveConfirm(true)}
          />
        </View>
      </KeyboardShiftView>

      <ActionSheetModal
        visible={Boolean(actionMember)}
        title={actionMember?.profile?.name || actionMember?.profile?.username || 'Member'}
        actions={memberActions}
        onClose={() => setActionMember(null)}
      />

      <ConfirmModal
        visible={leaveConfirm}
        title="Leave Group?"
        message="You will stop receiving messages from this group until invited back."
        confirmLabel="Leave"
        destructive
        onConfirm={() => {
          if (profile?.userId) removeMutation.mutate(profile.userId);
        }}
        onClose={() => setLeaveConfirm(false)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Modal>
  );
}
