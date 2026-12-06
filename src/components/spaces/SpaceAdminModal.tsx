import * as React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Share2, Trash2, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { spacesApi } from '@/lib/spaces-api';
import type { Space, SpaceVisibility } from '@/types';

type AdminTab = 'overview' | 'invites' | 'requests';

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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  React.useEffect(() => {
    setName(space.name);
    setDescription(space.description || '');
    setIconKey(space.iconKey || '');
    setVisibility(space.visibility || 'public');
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

  const editMutation = useMutation({
    mutationFn: () =>
      spacesApi.editSpace(space.id, {
        name: name.trim(),
        description: description.trim() || null,
        iconKey: iconKey.trim() || null,
        visibility,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      showToast('Space updated', undefined, 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not save changes.', 'error');
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: () => spacesApi.createInvite(space.id, { expiresInHours: 168 }),
    onSuccess: (inv) => {
      queryClient.invalidateQueries({ queryKey: ['space-invites', space.id] });
      showToast('Invite created', `Code: ${inv.code}`, 'success');
    },
    onError: (err: Error) => {
      showToast('Invite failed', err.message || 'Could not create invite.', 'error');
    },
  });

  const tabs: Array<{ key: AdminTab; label: string; show: boolean }> = [
    { key: 'overview', label: 'Overview', show: canManageSpace },
    { key: 'invites', label: 'Invites', show: canManageSpace || canCreateInvites },
    { key: 'requests', label: 'Requests', show: canManageSpace },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/65">
        <View className="h-[82%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <View className="flex-row items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Space Settings
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="flex-row border-b border-zinc-200 dark:border-zinc-800">
            {tabs
              .filter((t) => t.show)
              .map((t) => {
                const active = tab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setTab(t.key)}
                    className={`flex-1 py-3 items-center border-b-2 ${
                      active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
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
          </View>

          <ScrollView
            className="flex-1 px-5 pt-4"
            contentContainerStyle={{ paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {tab === 'overview' ? (
              <View>
                <View className="flex-row items-center gap-3 mb-4">
                  <SpaceIconBadge
                    space={{
                      name: name || space.name,
                      iconKey: iconKey.trim() || null,
                      iconUrl: iconKey.trim() ? undefined : space.iconUrl,
                    }}
                    size="lg"
                  />
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                      {name.trim() || space.name}
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      Space Icon Preview
                    </Text>
                  </View>
                </View>

                <Text className="text-xs font-medium text-zinc-500 mb-1.5">Space Name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  maxLength={100}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
                />

                <Text className="text-xs font-medium text-zinc-500 mb-1.5">
                  Icon URL or Key (optional)
                </Text>
                <TextInput
                  value={iconKey}
                  onChangeText={setIconKey}
                  placeholder="https://... or spaces/icon.png"
                  placeholderTextColor="#71717a"
                  autoCapitalize="none"
                  maxLength={256}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
                />

                <Text className="text-xs font-medium text-zinc-500 mb-1.5">Description</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  placeholder="Describe this Space..."
                  placeholderTextColor="#71717a"
                  className="min-h-[84px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
                />

                <Text className="text-xs font-medium text-zinc-500 mb-1.5">Visibility</Text>
                <View className="flex-row gap-2 mb-5">
                  {(['public', 'unlisted', 'private'] as SpaceVisibility[]).map((v) => {
                    const selected = visibility === v;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => setVisibility(v)}
                        className={`flex-1 rounded-xl border py-2 items-center ${
                          selected
                            ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold capitalize ${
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

                <Button
                  title={editMutation.isPending ? 'Saving...' : 'Save Changes'}
                  disabled={!name.trim() || editMutation.isPending}
                  onPress={() => editMutation.mutate()}
                />

                {isOwner ? (
                  <Button
                    variant="destructive"
                    title="Delete Space"
                    className="mt-4"
                    onPress={() => setConfirmDeleteOpen(true)}
                  />
                ) : null}
              </View>
            ) : null}

            {tab === 'invites' ? (
              <View className="gap-3">
                <Button
                  title="Generate New 7-Day Invite"
                  loading={createInviteMutation.isPending}
                  onPress={() => createInviteMutation.mutate()}
                >
                  <Plus size={15} color="#71717a" />
                </Button>

                {invitesQuery.isLoading ? (
                  <ActivityIndicator className="my-8" />
                ) : (invitesQuery.data || []).length === 0 ? (
                  <Text className="py-8 text-center text-xs text-zinc-500">
                    No active invites yet.
                  </Text>
                ) : (
                  (invitesQuery.data || []).map((inv) => (
                    <View
                      key={inv.code}
                      className="flex-row items-center justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3.5"
                    >
                      <View className="flex-1 mr-2">
                        <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          {inv.code}
                        </Text>
                        <Text className="text-xs text-zinc-500">
                          {inv.uses} uses
                          {inv.maxUses ? ` / ${inv.maxUses}` : ''}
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
                          <Share2 size={15} color="#71717a" />
                        </Pressable>
                        {canManageSpace ? (
                          <Pressable
                            onPress={() => {
                              void spacesApi.revokeInvite(space.id, inv.code).then(() => {
                                queryClient.invalidateQueries({
                                  queryKey: ['space-invites', space.id],
                                });
                              });
                            }}
                            className="p-2 rounded-lg bg-red-500/10"
                          >
                            <Trash2 size={15} color="#ef4444" />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'requests' ? (
              <View className="gap-3">
                {requestsQuery.isLoading ? (
                  <ActivityIndicator className="my-8" />
                ) : (requestsQuery.data || []).length === 0 ? (
                  <Text className="py-8 text-center text-xs text-zinc-500">
                    No pending join requests.
                  </Text>
                ) : (
                  (requestsQuery.data || []).map((req) => (
                    <View
                      key={req.id}
                      className="flex-row items-center justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3.5"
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
                              queryClient.invalidateQueries({
                                queryKey: ['space-join-requests', space.id],
                              });
                              queryClient.invalidateQueries({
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
                              queryClient.invalidateQueries({
                                queryKey: ['space-join-requests', space.id],
                              });
                            });
                          }}
                          className="p-2 rounded-lg bg-red-500/10"
                        >
                          <X size={16} color="#ef4444" />
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardShiftView>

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
              queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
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
