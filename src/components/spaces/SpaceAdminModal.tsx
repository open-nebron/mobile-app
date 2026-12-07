import * as React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowLeft,
  BarChart3,
  Check,
  History,
  Lock,
  Plus,
  Share2,
  Shield,
  Smile,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { spacesApi } from '@/lib/spaces-api';
import type { Space, SpaceVisibility } from '@/types';

type AdminTab =
  | 'overview'
  | 'roles'
  | 'bans'
  | 'invites'
  | 'requests'
  | 'audit'
  | 'analytics'
  | 'emojis';

const ROLE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#ef4444'];

function SectionLabel({ title }: { title: string }) {
  return (
    <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
      {title}
    </Text>
  );
}

export function SpaceAdminModal({
  visible,
  space,
  isOwner,
  canManageSpace,
  canCreateInvites,
  onClose,
  onDeleted,
}: {
  visible: boolean;
  space: Space;
  isOwner: boolean;
  canManageSpace: boolean;
  canCreateInvites: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [tab, setTab] = React.useState<AdminTab>(canManageSpace ? 'overview' : 'invites');
  const [name, setName] = React.useState(space.name);
  const [description, setDescription] = React.useState(space.description || '');
  const [iconKey, setIconKey] = React.useState(space.iconKey || '');
  const [visibility, setVisibility] = React.useState<SpaceVisibility>(space.visibility || 'public');
  const [encrypted, setEncrypted] = React.useState(Boolean(space.encryptionEnabled));
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleColor, setNewRoleColor] = React.useState(ROLE_COLORS[0]);
  const [analyticsPeriod, setAnalyticsPeriod] = React.useState<'7d' | '30d' | '90d'>('30d');

  React.useEffect(() => {
    setName(space.name);
    setDescription(space.description || '');
    setIconKey(space.iconKey || '');
    setVisibility(space.visibility || 'public');
    setEncrypted(Boolean(space.encryptionEnabled));
  }, [space]);

  const invitesQuery = useQuery({
    queryKey: ['space-invites', space.id],
    queryFn: () => spacesApi.listInvites(space.id),
    enabled: visible && tab === 'invites' && (canManageSpace || canCreateInvites),
  });

  const requestsQuery = useQuery({
    queryKey: ['space-join-requests', space.id],
    queryFn: () => spacesApi.listJoinRequests(space.id),
    enabled: visible && tab === 'requests' && canManageSpace,
  });

  const rolesQuery = useQuery({
    queryKey: ['space-roles', space.id],
    queryFn: () => spacesApi.listRoles(space.id),
    enabled: visible && tab === 'roles' && canManageSpace,
  });

  const bansQuery = useQuery({
    queryKey: ['space-bans', space.id],
    queryFn: () => spacesApi.listBans(space.id),
    enabled: visible && tab === 'bans' && canManageSpace,
  });

  const auditQuery = useQuery({
    queryKey: ['space-audit', space.id],
    queryFn: () => spacesApi.getAuditLog(space.id, { limit: 30 }),
    enabled: visible && tab === 'audit' && canManageSpace,
  });

  const analyticsQuery = useQuery({
    queryKey: ['space-analytics', space.id, analyticsPeriod],
    queryFn: () => spacesApi.getAnalytics(space.id, analyticsPeriod),
    enabled: visible && tab === 'analytics' && canManageSpace,
  });

  const emojisQuery = useQuery({
    queryKey: ['space-emojis', space.id],
    queryFn: () => spacesApi.listEmojis(space.id),
    enabled: visible && tab === 'emojis' && canManageSpace,
  });

  const editMutation = useMutation({
    mutationFn: () =>
      spacesApi.editSpace(space.id, {
        name: name.trim(),
        description: description.trim() || null,
        iconKey: iconKey.trim() || null,
        visibility,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      void queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      showToast('Space updated', undefined, 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not save changes.', 'error');
    },
  });

  const encryptionMutation = useMutation({
    mutationFn: (enabled: boolean) => spacesApi.setSpaceEncryption(space.id, enabled),
    onSuccess: (_res, enabled) => {
      setEncrypted(enabled);
      void queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      showToast(
        enabled ? 'Encryption Enabled' : 'Encryption Disabled',
        undefined,
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Encryption Error', err.message || 'Could not update encryption.', 'error');
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: () =>
      spacesApi.createRole(space.id, {
        name: newRoleName.trim(),
        color: newRoleColor,
      }),
    onSuccess: () => {
      setNewRoleName('');
      void queryClient.invalidateQueries({ queryKey: ['space-roles', space.id] });
      showToast('Role created', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Role failed', err.message || 'Could not create role.', 'error');
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: () => spacesApi.createInvite(space.id, { expiresInHours: 168 }),
    onSuccess: (inv) => {
      void queryClient.invalidateQueries({ queryKey: ['space-invites', space.id] });
      showToast('Invite created', `Code: ${inv.code}`, 'success');
    },
    onError: (err: Error) => {
      showToast('Invite failed', err.message || 'Could not create invite.', 'error');
    },
  });

  const tabs: Array<{ key: AdminTab; label: string; show: boolean }> = [
    { key: 'overview', label: 'Overview', show: canManageSpace },
    { key: 'roles', label: 'Roles', show: canManageSpace },
    { key: 'bans', label: 'Bans', show: canManageSpace },
    { key: 'invites', label: 'Invites', show: canManageSpace || canCreateInvites },
    { key: 'requests', label: 'Requests', show: canManageSpace },
    { key: 'audit', label: 'Audit', show: canManageSpace },
    { key: 'analytics', label: 'Analytics', show: canManageSpace },
    { key: 'emojis', label: 'Emojis', show: canManageSpace },
  ];

  const totalMessages = React.useMemo(
    () => (analyticsQuery.data?.messageActivity || []).reduce((s, d) => s + d.count, 0),
    [analyticsQuery.data]
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <Screen keyboardAvoiding edges={['top', 'bottom', 'left', 'right']}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-900">
          <View className="flex-row items-center gap-3 flex-1 mr-2">
            <Pressable
              onPress={onClose}
              hitSlop={10}
              className="w-9 h-9 rounded-full items-center justify-center bg-zinc-100 dark:bg-zinc-900"
            >
              <ArrowLeft size={18} color="#a1a1aa" />
            </Pressable>
            <View className="flex-1">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Space Settings
              </Text>
              <Text className="text-xs text-zinc-500" numberOfLines={1}>
                {space.name}
              </Text>
            </View>
          </View>

          {tab === 'overview' && canManageSpace ? (
            <Pressable
              disabled={!name.trim() || editMutation.isPending}
              onPress={() => editMutation.mutate()}
              className={`rounded-full px-4 py-1.5 ${
                !name.trim() || editMutation.isPending
                  ? 'bg-zinc-200 dark:bg-zinc-800 opacity-50'
                  : 'bg-zinc-900 dark:bg-zinc-100'
              }`}
            >
              <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                {editMutation.isPending ? 'Saving...' : 'Save'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Underline Tab Bar */}
        <View className="border-b border-zinc-200/70 dark:border-zinc-900">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="px-4 gap-5"
          >
            {tabs
              .filter((t) => t.show)
              .map((t) => {
                const active = tab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setTab(t.key)}
                    className={`py-3 border-b-2 ${
                      active
                        ? 'border-zinc-900 dark:border-zinc-100'
                        : 'border-transparent'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                      }`}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
          </ScrollView>
        </View>

        <ScrollView
          className="flex-1 px-4 pt-5"
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {tab === 'overview' ? (
            <View className="gap-5">
              {/* Identity Preview */}
              <View className="flex-row items-center gap-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4">
                <SpaceIconBadge
                  space={{
                    name: name || space.name,
                    iconKey: iconKey.trim() || null,
                    iconUrl: iconKey.trim() ? undefined : space.iconUrl,
                  }}
                  size="lg"
                />
                <View className="flex-1">
                  <Text
                    className="text-base font-bold text-zinc-900 dark:text-zinc-100"
                    numberOfLines={1}
                  >
                    {name.trim() || space.name}
                  </Text>
                  <Text className="text-xs text-zinc-500 mt-0.5 capitalize">
                    {visibility} · {space.memberCount || 1}{' '}
                    {(space.memberCount || 1) === 1 ? 'member' : 'members'}
                  </Text>
                </View>
              </View>

              {/* General Fields */}
              <View className="gap-4">
                <View>
                  <SectionLabel title="Space Name" />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    maxLength={100}
                    placeholder="Enter Space name"
                    placeholderTextColor="#71717a"
                    className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </View>

                <View>
                  <SectionLabel title="Icon URL or Key" />
                  <TextInput
                    value={iconKey}
                    onChangeText={setIconKey}
                    placeholder="https://... or spaces/icon.png"
                    placeholderTextColor="#71717a"
                    autoCapitalize="none"
                    maxLength={256}
                    className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </View>

                <View>
                  <SectionLabel title="Description" />
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    textAlignVertical="top"
                    placeholder="What is this Space about?"
                    placeholderTextColor="#71717a"
                    className="min-h-[92px] rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </View>

                <View>
                  <SectionLabel title="Visibility" />
                  <View className="flex-row rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-1 gap-1">
                    {(['public', 'unlisted', 'private'] as SpaceVisibility[]).map((v) => {
                      const selected = visibility === v;
                      return (
                        <Pressable
                          key={v}
                          onPress={() => setVisibility(v)}
                          className={`flex-1 rounded-lg py-2 items-center ${
                            selected ? 'bg-zinc-900 dark:bg-zinc-100' : ''
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold capitalize ${
                              selected ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                            }`}
                          >
                            {v}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Security */}
              <View>
                <SectionLabel title="Privacy & Security" />
                <View className="flex-row items-center justify-between rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3.5">
                  <View className="flex-row items-center gap-3 flex-1 mr-3">
                    <Lock size={17} color="#a1a1aa" />
                    <View className="flex-1">
                      <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        E2E Channel Encryption
                      </Text>
                      <Text className="text-xs text-zinc-500 mt-0.5">
                        Encrypt text channel messages end-to-end
                      </Text>
                    </View>
                  </View>
                  <ToggleSwitch
                    value={encrypted}
                    disabled={encryptionMutation.isPending}
                    onValueChange={(next) => encryptionMutation.mutate(next)}
                  />
                </View>
              </View>

              {/* Actions */}
              <View className="gap-3 pt-1">
                <Button
                  title={editMutation.isPending ? 'Saving Changes...' : 'Save Changes'}
                  disabled={!name.trim() || editMutation.isPending}
                  onPress={() => editMutation.mutate()}
                />

                {isOwner ? (
                  <Pressable
                    onPress={() => setConfirmDeleteOpen(true)}
                    className="flex-row items-center justify-center gap-2 rounded-xl bg-red-500/10 py-3.5"
                  >
                    <Trash2 size={15} color="#f87171" />
                    <Text className="text-sm font-semibold text-red-400">Delete Space</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {tab === 'roles' ? (
            <View className="gap-5">
              <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-3.5">
                <SectionLabel title="Create Role" />
                <TextInput
                  value={newRoleName}
                  onChangeText={setNewRoleName}
                  placeholder="Role name (e.g. Moderator)"
                  placeholderTextColor="#71717a"
                  className="rounded-xl bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
                <View className="flex-row items-center justify-between pt-0.5">
                  <View className="flex-row gap-2.5">
                    {ROLE_COLORS.map((c) => {
                      const active = newRoleColor === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => setNewRoleColor(c)}
                          style={{ backgroundColor: c }}
                          className="w-7 h-7 rounded-full items-center justify-center"
                        >
                          {active ? <Check size={14} color="#ffffff" /> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    disabled={!newRoleName.trim() || createRoleMutation.isPending}
                    onPress={() => createRoleMutation.mutate()}
                    className={`flex-row items-center gap-1.5 rounded-full px-4 py-2 ${
                      !newRoleName.trim() || createRoleMutation.isPending
                        ? 'bg-zinc-300 dark:bg-zinc-800 opacity-50'
                        : 'bg-zinc-900 dark:bg-zinc-100'
                    }`}
                  >
                    <Plus size={14} color={!newRoleName.trim() ? '#a1a1aa' : '#09090b'} />
                    <Text
                      className={`text-xs font-semibold ${
                        !newRoleName.trim()
                          ? 'text-zinc-500'
                          : 'text-white dark:text-zinc-950'
                      }`}
                    >
                      Add
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View>
                <SectionLabel title={`Existing Roles (${(rolesQuery.data || []).length})`} />
                {rolesQuery.isLoading ? (
                  <CardListSkeleton count={3} />
                ) : (rolesQuery.data || []).length === 0 ? (
                  <Text className="py-10 text-center text-xs text-zinc-500">No roles found.</Text>
                ) : (
                  <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                    {(rolesQuery.data || []).map((role, idx, arr) => (
                      <View
                        key={role.id}
                        className={`flex-row items-center justify-between px-4 py-3.5 ${
                          idx < arr.length - 1
                            ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                            : ''
                        }`}
                      >
                        <View className="flex-row items-center gap-3 flex-1">
                          <View
                            style={{ backgroundColor: role.color || '#71717a' }}
                            className="w-3 h-3 rounded-full"
                          />
                          <View className="flex-1">
                            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {role.name}
                            </Text>
                            <Text className="text-xs text-zinc-500 mt-0.5">
                              {role.isDefault ? 'Default member role' : 'Custom role'}
                            </Text>
                          </View>
                        </View>
                        {!role.isDefault && !role.isManaged ? (
                          <Pressable
                            onPress={() => {
                              void spacesApi.deleteRole(space.id, role.id).then(() => {
                                void queryClient.invalidateQueries({
                                  queryKey: ['space-roles', space.id],
                                });
                                showToast('Role deleted', undefined, 'success');
                              });
                            }}
                            className="p-2 rounded-lg bg-red-500/10"
                          >
                            <Trash2 size={15} color="#f87171" />
                          </Pressable>
                        ) : (
                          <Shield size={16} color="#71717a" />
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          ) : null}

          {tab === 'bans' ? (
            <View className="gap-3">
              {bansQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : (bansQuery.data || []).length === 0 ? (
                <View className="py-16 items-center gap-2">
                  <UserCheck size={24} color="#71717a" />
                  <Text className="text-sm font-medium text-zinc-400">No banned users</Text>
                  <Text className="text-xs text-zinc-500">
                    Members banned from this Space will appear here.
                  </Text>
                </View>
              ) : (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                  {(bansQuery.data || []).map((ban, idx, arr) => (
                    <View
                      key={ban.userId}
                      className={`flex-row items-center justify-between px-4 py-3.5 ${
                        idx < arr.length - 1
                          ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                          : ''
                      }`}
                    >
                      <View className="flex-1 mr-3">
                        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          User {ban.userId.slice(0, 10)}...
                        </Text>
                        <Text className="text-xs text-zinc-500 mt-0.5">
                          {ban.reason || 'Banned by moderator'}
                        </Text>
                      </View>
                      <Button
                        size="sm"
                        variant="outline"
                        title="Unban"
                        onPress={() => {
                          void spacesApi.unbanMember(space.id, ban.userId).then(() => {
                            void queryClient.invalidateQueries({
                              queryKey: ['space-bans', space.id],
                            });
                            showToast('User unbanned', undefined, 'success');
                          });
                        }}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {tab === 'invites' ? (
            <View className="gap-4">
              <Button
                title="Generate 7-Day Invite"
                loading={createInviteMutation.isPending}
                onPress={() => createInviteMutation.mutate()}
              />

              {invitesQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : (invitesQuery.data || []).length === 0 ? (
                <Text className="py-12 text-center text-xs text-zinc-500">
                  No active invites yet.
                </Text>
              ) : (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                  {(invitesQuery.data || []).map((inv, idx, arr) => (
                    <View
                      key={inv.code}
                      className={`flex-row items-center justify-between px-4 py-3.5 ${
                        idx < arr.length - 1
                          ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                          : ''
                      }`}
                    >
                      <View className="flex-1 mr-2">
                        <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          {inv.code}
                        </Text>
                        <Text className="text-xs text-zinc-500 mt-0.5">
                          {inv.uses} uses{inv.maxUses ? ` / ${inv.maxUses}` : ''}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Pressable
                          onPress={() => {
                            void Share.share({
                              message: `Join ${space.name} on Nebron using invite code: ${inv.code}`,
                            });
                          }}
                          className="p-2 rounded-lg bg-zinc-200 dark:bg-zinc-800"
                        >
                          <Share2 size={15} color="#a1a1aa" />
                        </Pressable>
                        {canManageSpace ? (
                          <Pressable
                            onPress={() => {
                              void spacesApi.revokeInvite(space.id, inv.code).then(() => {
                                void queryClient.invalidateQueries({
                                  queryKey: ['space-invites', space.id],
                                });
                              });
                            }}
                            className="p-2 rounded-lg bg-red-500/10"
                          >
                            <Trash2 size={15} color="#f87171" />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {tab === 'requests' ? (
            <View className="gap-3">
              {requestsQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : (requestsQuery.data || []).length === 0 ? (
                <Text className="py-12 text-center text-xs text-zinc-500">
                  No pending join requests.
                </Text>
              ) : (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                  {(requestsQuery.data || []).map((req, idx, arr) => (
                    <View
                      key={req.id}
                      className={`flex-row items-center justify-between px-4 py-3.5 ${
                        idx < arr.length - 1
                          ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                          : ''
                      }`}
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                        <Avatar
                          uri={req.user?.avatarUrl}
                          name={req.user?.name || req.user?.username}
                          size="sm"
                        />
                        <View className="flex-1">
                          <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {req.user?.name || req.user?.username || 'Member'}
                          </Text>
                          {req.user?.username ? (
                            <Text className="text-xs text-zinc-500">@{req.user.username}</Text>
                          ) : null}
                        </View>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Pressable
                          onPress={() => {
                            void spacesApi.approveJoinRequest(space.id, req.id).then(() => {
                              void queryClient.invalidateQueries({
                                queryKey: ['space-join-requests', space.id],
                              });
                              void queryClient.invalidateQueries({
                                queryKey: ['space-members', space.id],
                              });
                            });
                          }}
                          className="p-2 rounded-lg bg-emerald-500/15"
                        >
                          <Check size={16} color="#10b981" />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void spacesApi.rejectJoinRequest(space.id, req.id).then(() => {
                              void queryClient.invalidateQueries({
                                queryKey: ['space-join-requests', space.id],
                              });
                            });
                          }}
                          className="p-2 rounded-lg bg-red-500/10"
                        >
                          <X size={16} color="#f87171" />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {tab === 'audit' ? (
            <View className="gap-2.5">
              {auditQuery.isLoading ? (
                <CardListSkeleton count={4} />
              ) : (auditQuery.data?.data || []).length === 0 ? (
                <View className="py-16 items-center gap-2">
                  <History size={24} color="#71717a" />
                  <Text className="text-sm font-medium text-zinc-400">No audit events yet</Text>
                </View>
              ) : (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                  {(auditQuery.data?.data || []).map((entry, idx, arr) => (
                    <View
                      key={entry.id}
                      className={`px-4 py-3 gap-1 ${
                        idx < arr.length - 1
                          ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                          : ''
                      }`}
                    >
                      <View className="flex-row items-center justify-between">
                        <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {entry.action}
                        </Text>
                        <Text className="text-[11px] text-zinc-500">
                          {formatDistanceToNow(new Date(entry.createdAt), { addSuffix: true })}
                        </Text>
                      </View>
                      <Text className="text-xs text-zinc-500">
                        @{entry.actor?.username || 'member'} · {entry.target}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}

          {tab === 'analytics' ? (
            <View className="gap-4">
              <View className="flex-row rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-1 gap-1">
                {(['7d', '30d', '90d'] as const).map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setAnalyticsPeriod(p)}
                    className={`flex-1 rounded-lg py-1.5 items-center ${
                      analyticsPeriod === p ? 'bg-zinc-900 dark:bg-zinc-100' : ''
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold uppercase ${
                        analyticsPeriod === p
                          ? 'text-white dark:text-zinc-950'
                          : 'text-zinc-500'
                      }`}
                    >
                      {p}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {analyticsQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : !analyticsQuery.data ? (
                <View className="py-14 items-center gap-2">
                  <BarChart3 size={24} color="#71717a" />
                  <Text className="text-xs text-zinc-500">No analytics data yet.</Text>
                </View>
              ) : (
                <View className="gap-4">
                  <View className="flex-row gap-3">
                    <View className="flex-1 rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-1">
                      <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                        Messages
                      </Text>
                      <Text className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                        {totalMessages}
                      </Text>
                    </View>
                    <View className="flex-1 rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-1">
                      <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                        Channels
                      </Text>
                      <Text className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                        {analyticsQuery.data.channelBreakdown.length}
                      </Text>
                    </View>
                  </View>

                  <View>
                    <SectionLabel title="Channel Activity" />
                    <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-2.5">
                      {analyticsQuery.data.channelBreakdown.length === 0 ? (
                        <Text className="text-xs text-zinc-500">No channel messages yet.</Text>
                      ) : (
                        analyticsQuery.data.channelBreakdown.slice(0, 6).map((ch) => (
                          <View
                            key={ch.channelId}
                            className="flex-row items-center justify-between py-0.5"
                          >
                            <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              #{ch.name}
                            </Text>
                            <Text className="text-xs text-zinc-500">
                              {ch.messageCount} msgs · {ch.uniqueAuthors} authors
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                </View>
              )}
            </View>
          ) : null}

          {tab === 'emojis' ? (
            <View className="gap-3">
              {emojisQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : (emojisQuery.data || []).length === 0 ? (
                <View className="py-16 items-center gap-2">
                  <Smile size={24} color="#71717a" />
                  <Text className="text-sm font-medium text-zinc-400">No custom emojis</Text>
                  <Text className="text-xs text-zinc-500">
                    Custom Space emojis uploaded on web appear here.
                  </Text>
                </View>
              ) : (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                  {(emojisQuery.data || []).map((em, idx, arr) => (
                    <View
                      key={em.id}
                      className={`flex-row items-center justify-between px-4 py-3 ${
                        idx < arr.length - 1
                          ? 'border-b border-zinc-200/70 dark:border-zinc-800/70'
                          : ''
                      }`}
                    >
                      <View className="flex-row items-center gap-3">
                        <Image
                          source={{ uri: em.imageUrl }}
                          className="w-8 h-8 rounded-lg"
                          resizeMode="contain"
                        />
                        <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          :{em.name}:
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          void spacesApi.deleteEmoji(space.id, em.id).then(() => {
                            void queryClient.invalidateQueries({
                              queryKey: ['space-emojis', space.id],
                            });
                          });
                        }}
                        className="p-2 rounded-lg bg-red-500/10"
                      >
                        <Trash2 size={15} color="#f87171" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}
        </ScrollView>
      </Screen>

      <ConfirmModal
        visible={confirmDeleteOpen}
        title="Delete Space?"
        message={`Permanently delete ${space.name} and all its channels? This cannot be undone.`}
        confirmLabel="Delete Space"
        destructive
        onConfirm={() => {
          void spacesApi
            .deleteSpace(space.id)
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
              onClose();
              onDeleted();
            })
            .catch((err: Error) => {
              showToast('Delete failed', err.message || 'Permission denied.', 'error');
            });
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </Modal>
  );
}
