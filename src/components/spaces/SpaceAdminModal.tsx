import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { formatDistanceToNow } from 'date-fns';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronRight,
  History,
  ImagePlus,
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
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import type { ShareTarget } from '@/lib/share-utils';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import {
  PERMISSION_GROUPS,
  hasBit,
  togglePermissionBit,
} from '@/lib/permissions';
import { resolveSpaceAssetUri, spacesApi } from '@/lib/spaces-api';
import { uploadPresignedAsset } from '@/lib/upload-helper';
import { useServerStore } from '@/stores/server-store';
import type { Space, SpaceChannel, SpaceRole, SpaceVisibility } from '@/types';

type AdminTab =
  | 'overview'
  | 'roles'
  | 'welcome'
  | 'bans'
  | 'invites'
  | 'requests'
  | 'audit'
  | 'analytics'
  | 'emojis';

const ROLE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#ef4444'];
const AFK_TIMEOUTS = [
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
  { label: '15m', seconds: 900 },
  { label: '30m', seconds: 1800 },
];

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
  channels = [],
  isOwner,
  canManageSpace,
  canCreateInvites,
  onClose,
  onDeleted,
}: {
  visible: boolean;
  space: Space;
  channels?: SpaceChannel[];
  isOwner: boolean;
  canManageSpace: boolean;
  canCreateInvites: boolean;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);
  const [tab, setTab] = React.useState<AdminTab>(canManageSpace ? 'overview' : 'invites');
  const [name, setName] = React.useState(space.name);
  const [description, setDescription] = React.useState(space.description || '');
  const [iconKey, setIconKey] = React.useState(space.iconKey || '');
  const [bannerKey, setBannerKey] = React.useState(space.bannerKey || '');
  const [visibility, setVisibility] = React.useState<SpaceVisibility>(space.visibility || 'public');
  const [encrypted, setEncrypted] = React.useState(Boolean(space.encryptionEnabled));
  const [afkChannelId, setAfkChannelId] = React.useState<string | null>(space.afkChannelId ?? null);
  const [afkTimeoutSeconds, setAfkTimeoutSeconds] = React.useState<number>(
    space.afkTimeoutSeconds || 300
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

  const [newRoleName, setNewRoleName] = React.useState('');
  const [newRoleColor, setNewRoleColor] = React.useState(ROLE_COLORS[0]);
  const [editingRole, setEditingRole] = React.useState<SpaceRole | null>(null);
  const [roleDraftName, setRoleDraftName] = React.useState('');
  const [roleDraftColor, setRoleDraftColor] = React.useState<string | null>(null);
  const [roleDraftPerms, setRoleDraftPerms] = React.useState('0');

  const [welcomeEnabled, setWelcomeEnabled] = React.useState(
    Boolean(space.welcomeScreen?.enabled)
  );
  const [welcomeTitle, setWelcomeTitle] = React.useState(
    space.welcomeScreen?.title || `Welcome to ${space.name}`
  );
  const [welcomeDesc, setWelcomeDesc] = React.useState(
    space.welcomeScreen?.description || ''
  );
  const [welcomeChannelIds, setWelcomeChannelIds] = React.useState<string[]>(
    (space.welcomeScreen?.channels || []).map((c) => c.channelId)
  );

  const [emojiName, setEmojiName] = React.useState('');
  const [uploadingEmoji, setUploadingEmoji] = React.useState(false);
  const [uploadingAsset, setUploadingAsset] = React.useState<'icon' | 'banner' | null>(null);
  const [analyticsPeriod, setAnalyticsPeriod] = React.useState<'7d' | '30d' | '90d'>('30d');

  React.useEffect(() => {
    setName(space.name);
    setDescription(space.description || '');
    setIconKey(space.iconKey || '');
    setBannerKey(space.bannerKey || '');
    setVisibility(space.visibility || 'public');
    setEncrypted(Boolean(space.encryptionEnabled));
    setAfkChannelId(space.afkChannelId ?? null);
    setAfkTimeoutSeconds(space.afkTimeoutSeconds || 300);
    setWelcomeEnabled(Boolean(space.welcomeScreen?.enabled));
    setWelcomeTitle(space.welcomeScreen?.title || `Welcome to ${space.name}`);
    setWelcomeDesc(space.welcomeScreen?.description || '');
    setWelcomeChannelIds((space.welcomeScreen?.channels || []).map((c) => c.channelId));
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
    mutationFn: async () => {
      await spacesApi.editSpace(space.id, {
        name: name.trim(),
        description: description.trim() || null,
        iconKey: iconKey.trim() || null,
        bannerKey: bannerKey.trim() || null,
        visibility,
      });
      await spacesApi
        .updateAfkConfig(space.id, {
          channelId: afkChannelId,
          timeoutSeconds: afkTimeoutSeconds,
        })
        .catch(() => undefined);
    },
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

  const editRoleMutation = useMutation({
    mutationFn: () => {
      if (!editingRole) throw new Error('No role selected');
      return spacesApi.editRole(space.id, editingRole.id, {
        ...(editingRole.isDefault ? {} : { name: roleDraftName.trim() }),
        color: roleDraftColor,
        permissions: roleDraftPerms,
      });
    },
    onSuccess: (updated) => {
      setEditingRole(updated);
      void queryClient.invalidateQueries({ queryKey: ['space-roles', space.id] });
      showToast('Role saved', `${updated.name} permissions updated.`, 'success');
    },
    onError: (err: Error) => {
      showToast('Save failed', err.message || 'Could not update role.', 'error');
    },
  });

  const welcomeMutation = useMutation({
    mutationFn: () =>
      spacesApi.updateWelcomeScreen(space.id, {
        enabled: welcomeEnabled,
        title: welcomeTitle.trim() || `Welcome to ${space.name}`,
        description: welcomeDesc.trim(),
        channels: welcomeChannelIds.map((id) => {
          const ch = channels.find((c) => c.id === id);
          return { channelId: id, description: ch?.topic || `Explore #${ch?.name || 'channel'}` };
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      showToast('Welcome screen saved', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Save failed', err.message || 'Could not save welcome screen.', 'error');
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
    { key: 'welcome', label: 'Welcome', show: canManageSpace },
    { key: 'bans', label: 'Bans', show: canManageSpace },
    { key: 'invites', label: 'Invites', show: canManageSpace || canCreateInvites },
    { key: 'requests', label: 'Requests', show: canManageSpace },
    { key: 'audit', label: 'Audit', show: canManageSpace },
    { key: 'analytics', label: 'Analytics', show: canManageSpace },
    { key: 'emojis', label: 'Emojis', show: canManageSpace },
  ];

  const voiceChannels = React.useMemo(
    () => channels.filter((c) => c.kind === 'voice'),
    [channels]
  );

  const handleUploadSpaceAsset = async (kind: 'icon' | 'banner') => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: kind === 'icon' ? [1, 1] : [16, 9],
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setUploadingAsset(kind);
    try {
      const objectKey = await spacesApi.uploadSpaceAsset(
        space.id,
        kind,
        {
          uri: asset.uri,
          name: asset.fileName,
          mimeType: asset.mimeType,
          fileSize: asset.fileSize,
        },
        serverConfig
      );
      await spacesApi.editSpace(space.id, {
        [kind === 'icon' ? 'iconKey' : 'bannerKey']: objectKey,
      });
      if (kind === 'icon') {
        setIconKey(objectKey);
      } else {
        setBannerKey(objectKey);
      }
      void queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      void queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      showToast(
        kind === 'icon' ? 'Space icon updated' : 'Space banner updated',
        undefined,
        'success'
      );
    } catch (err) {
      showToast(
        'Upload failed',
        err instanceof Error ? err.message : `Could not upload ${kind}.`,
        'error'
      );
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleRemoveSpaceAsset = async (kind: 'icon' | 'banner') => {
    setUploadingAsset(kind);
    try {
      await spacesApi.editSpace(space.id, {
        [kind === 'icon' ? 'iconKey' : 'bannerKey']: null,
      });
      if (kind === 'icon') {
        setIconKey('');
      } else {
        setBannerKey('');
      }
      void queryClient.invalidateQueries({ queryKey: ['space', space.id] });
      void queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      showToast(
        kind === 'icon' ? 'Space icon removed' : 'Space banner removed',
        undefined,
        'success'
      );
    } catch (err) {
      showToast(
        'Remove failed',
        err instanceof Error ? err.message : `Could not remove ${kind}.`,
        'error'
      );
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleUploadEmoji = async () => {
    const cleaned = emojiName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleaned.length < 2 || cleaned.length > 32) {
      showToast('Invalid name', 'Use 2–32 letters, numbers, or underscores.', 'error');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const isGif = (asset.mimeType || '').includes('gif');
    const contentType = isGif ? 'image/gif' : 'image/png';
    const contentLength = Math.min(256 * 1024, Math.max(1024, asset.fileSize || 32768));

    setUploadingEmoji(true);
    try {
      const slot = await spacesApi.getEmojiUploadUrl(space.id, {
        contentType,
        contentLength,
      });
      await uploadPresignedAsset(
        slot,
        {
          uri: asset.uri,
          name: asset.fileName || `${cleaned}.${isGif ? 'gif' : 'png'}`,
          mimeType: contentType,
          fileSize: asset.fileSize,
        },
        serverConfig
      );
      await spacesApi.confirmEmoji(space.id, { name: cleaned, objectKey: slot.objectKey });
      setEmojiName('');
      void queryClient.invalidateQueries({ queryKey: ['space-emojis', space.id] });
      showToast('Emoji uploaded', `:${cleaned}:`, 'success');
    } catch (err) {
      showToast('Upload failed', err instanceof Error ? err.message : 'Could not upload emoji.', 'error');
    } finally {
      setUploadingEmoji(false);
    }
  };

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
                  <SectionLabel title="Space Icon" />
                  <View className="flex-row items-center gap-3 rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-3">
                    <SpaceIconBadge
                      space={{
                        name: name || space.name,
                        iconKey: iconKey.trim() || null,
                        iconUrl: iconKey.trim() ? undefined : space.iconUrl,
                      }}
                      size="md"
                    />
                    <Pressable
                      disabled={uploadingAsset !== null}
                      onPress={() => void handleUploadSpaceAsset('icon')}
                      className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 py-2.5 px-3"
                    >
                      {uploadingAsset === 'icon' ? (
                        <ActivityIndicator size="small" color="#71717a" />
                      ) : (
                        <ImagePlus size={15} color="#71717a" />
                      )}
                      <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                        {uploadingAsset === 'icon' ? 'Uploading...' : 'Upload from Gallery'}
                      </Text>
                    </Pressable>
                    {iconKey.trim() || space.iconUrl ? (
                      <Pressable
                        disabled={uploadingAsset !== null}
                        onPress={() => void handleRemoveSpaceAsset('icon')}
                        className="rounded-xl bg-red-500/10 p-2.5"
                      >
                        <Trash2 size={15} color="#ef4444" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                <View>
                  <SectionLabel title="Space Banner" />
                  <View className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-3 gap-3">
                    {resolveSpaceAssetUri(bannerKey.trim() || space.bannerUrl, serverConfig) ? (
                      <Image
                        source={{
                          uri: resolveSpaceAssetUri(bannerKey.trim() || space.bannerUrl, serverConfig)!,
                        }}
                        className="w-full h-28 rounded-xl bg-zinc-200 dark:bg-zinc-800"
                        resizeMode="cover"
                      />
                    ) : null}
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        disabled={uploadingAsset !== null}
                        onPress={() => void handleUploadSpaceAsset('banner')}
                        className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 py-2.5 px-3"
                      >
                        {uploadingAsset === 'banner' ? (
                          <ActivityIndicator size="small" color="#71717a" />
                        ) : (
                          <ImagePlus size={15} color="#71717a" />
                        )}
                        <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                          {uploadingAsset === 'banner' ? 'Uploading...' : 'Upload Banner from Gallery'}
                        </Text>
                      </Pressable>
                      {bannerKey.trim() || space.bannerUrl ? (
                        <Pressable
                          disabled={uploadingAsset !== null}
                          onPress={() => void handleRemoveSpaceAsset('banner')}
                          className="rounded-xl bg-red-500/10 p-2.5"
                        >
                          <Trash2 size={15} color="#ef4444" />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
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

              {/* Security & AFK */}
              <View className="gap-3">
                <SectionLabel title="Privacy & AFK" />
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

                {voiceChannels.length > 0 ? (
                  <View className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-3">
                    <View>
                      <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        AFK Voice Channel
                      </Text>
                      <Text className="text-xs text-zinc-500 mt-0.5">
                        Move inactive voice users automatically
                      </Text>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                      <Pressable
                        onPress={() => setAfkChannelId(null)}
                        className={`rounded-full px-3 py-1.5 ${
                          !afkChannelId ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-800'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            !afkChannelId ? 'text-white dark:text-zinc-950' : 'text-zinc-400'
                          }`}
                        >
                          None
                        </Text>
                      </Pressable>
                      {voiceChannels.map((vc) => {
                        const sel = afkChannelId === vc.id;
                        return (
                          <Pressable
                            key={vc.id}
                            onPress={() => setAfkChannelId(vc.id)}
                            className={`rounded-full px-3 py-1.5 ${
                              sel ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-800'
                            }`}
                          >
                            <Text
                              className={`text-xs font-semibold ${
                                sel ? 'text-white dark:text-zinc-950' : 'text-zinc-400'
                              }`}
                            >
                              {vc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                    {afkChannelId ? (
                      <View className="flex-row gap-1.5">
                        {AFK_TIMEOUTS.map((t) => {
                          const sel = afkTimeoutSeconds === t.seconds;
                          return (
                            <Pressable
                              key={t.seconds}
                              onPress={() => setAfkTimeoutSeconds(t.seconds)}
                              className={`flex-1 rounded-lg py-1.5 items-center ${
                                sel ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-800'
                              }`}
                            >
                              <Text
                                className={`text-xs font-semibold ${
                                  sel ? 'text-white dark:text-zinc-950' : 'text-zinc-400'
                                }`}
                              >
                                {t.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                ) : null}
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
                <SectionLabel title={`Existing Roles (${(rolesQuery.data || []).length}) · Tap to edit permissions`} />
                {rolesQuery.isLoading ? (
                  <CardListSkeleton count={3} />
                ) : (rolesQuery.data || []).length === 0 ? (
                  <Text className="py-10 text-center text-xs text-zinc-500">No roles found.</Text>
                ) : (
                  <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                    {(rolesQuery.data || []).map((role, idx, arr) => (
                      <Pressable
                        key={role.id}
                        onPress={() => {
                          setEditingRole(role);
                          setRoleDraftName(role.name);
                          setRoleDraftColor(role.color ?? null);
                          setRoleDraftPerms(role.permissions || '0');
                        }}
                        className={`flex-row items-center justify-between px-4 py-3.5 active:opacity-80 ${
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
                        <View className="flex-row items-center gap-2">
                          {!role.isDefault && !role.isManaged ? (
                            <Pressable
                              onPress={() => {
                                void spacesApi.deleteRole(space.id, role.id).then(() => {
                                  if (editingRole?.id === role.id) setEditingRole(null);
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
                          <ChevronRight size={16} color="#71717a" />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              {editingRole ? (
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Edit {editingRole.name}
                    </Text>
                    <Pressable onPress={() => setEditingRole(null)} className="p-1">
                      <X size={16} color="#71717a" />
                    </Pressable>
                  </View>

                  {!editingRole.isDefault ? (
                    <TextInput
                      value={roleDraftName}
                      onChangeText={setRoleDraftName}
                      placeholder="Role name"
                      placeholderTextColor="#71717a"
                      className="rounded-xl bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  ) : null}

                  <View className="flex-row gap-2.5">
                    {ROLE_COLORS.map((c) => {
                      const active = roleDraftColor === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => setRoleDraftColor(c)}
                          style={{ backgroundColor: c }}
                          className="w-7 h-7 rounded-full items-center justify-center"
                        >
                          {active ? <Check size={14} color="#ffffff" /> : null}
                        </Pressable>
                      );
                    })}
                  </View>

                  {PERMISSION_GROUPS.map((group) => (
                    <View key={group.id} className="gap-2">
                      <SectionLabel title={group.title} />
                      <View className="rounded-xl bg-white dark:bg-zinc-950 overflow-hidden">
                        {group.items.map((perm, pIdx) => {
                          const enabled = hasBit(roleDraftPerms, perm.bit);
                          return (
                            <View
                              key={perm.key}
                              className={`flex-row items-center justify-between px-3.5 py-2.5 ${
                                pIdx < group.items.length - 1
                                  ? 'border-b border-zinc-200/60 dark:border-zinc-900'
                                  : ''
                              }`}
                            >
                              <View className="flex-1 mr-3">
                                <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                  {perm.label}
                                </Text>
                                <Text className="text-[11px] text-zinc-500 mt-0.5">
                                  {perm.description}
                                </Text>
                              </View>
                              <ToggleSwitch
                                value={enabled}
                                onValueChange={() =>
                                  setRoleDraftPerms((prev) => togglePermissionBit(prev, perm.bit))
                                }
                              />
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  ))}

                  <Button
                    title={editRoleMutation.isPending ? 'Saving Role...' : 'Save Role Permissions'}
                    loading={editRoleMutation.isPending}
                    onPress={() => editRoleMutation.mutate()}
                  />
                </View>
              ) : null}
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
                            setShareTarget({
                              kind: 'space_invite',
                              spaceId: space.id,
                              spaceName: space.name,
                              code: inv.code,
                              url: inv.url,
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

          {tab === 'welcome' ? (
            <View className="gap-4">
              <View className="flex-row items-center justify-between rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3.5">
                <View className="flex-1 mr-3">
                  <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Enable Welcome Screen
                  </Text>
                  <Text className="text-xs text-zinc-500 mt-0.5">
                    Show an onboarding card when new members join
                  </Text>
                </View>
                <ToggleSwitch value={welcomeEnabled} onValueChange={setWelcomeEnabled} />
              </View>

              <View>
                <SectionLabel title="Welcome Title" />
                <TextInput
                  value={welcomeTitle}
                  onChangeText={setWelcomeTitle}
                  placeholder={`Welcome to ${space.name}`}
                  placeholderTextColor="#71717a"
                  className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              <View>
                <SectionLabel title="Description" />
                <TextInput
                  value={welcomeDesc}
                  onChangeText={setWelcomeDesc}
                  multiline
                  textAlignVertical="top"
                  placeholder="Tell new members where to start..."
                  placeholderTextColor="#71717a"
                  className="min-h-[84px] rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              {channels.length > 0 ? (
                <View>
                  <SectionLabel title="Recommended Channels" />
                  <View className="flex-row flex-wrap gap-2">
                    {channels.slice(0, 12).map((ch) => {
                      const selected = welcomeChannelIds.includes(ch.id);
                      return (
                        <Pressable
                          key={ch.id}
                          onPress={() =>
                            setWelcomeChannelIds((prev) =>
                              selected ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                            )
                          }
                          className={`rounded-full px-3.5 py-1.5 ${
                            selected ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              selected ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                            }`}
                          >
                            #{ch.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <Button
                title={welcomeMutation.isPending ? 'Saving...' : 'Save Welcome Screen'}
                loading={welcomeMutation.isPending}
                onPress={() => welcomeMutation.mutate()}
              />
            </View>
          ) : null}

          {tab === 'emojis' ? (
            <View className="gap-4">
              <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-3">
                <SectionLabel title="Upload Custom Emoji" />
                <TextInput
                  value={emojiName}
                  onChangeText={setEmojiName}
                  autoCapitalize="none"
                  placeholder="emoji_name (2-32 chars)"
                  placeholderTextColor="#71717a"
                  className="rounded-xl bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
                <Pressable
                  disabled={uploadingEmoji}
                  onPress={() => void handleUploadEmoji()}
                  className="flex-row items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 py-2.5"
                >
                  <ImagePlus size={15} color="#09090b" />
                  <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                    {uploadingEmoji ? 'Uploading...' : 'Pick Image & Upload'}
                  </Text>
                </Pressable>
              </View>

              {emojisQuery.isLoading ? (
                <CardListSkeleton count={3} />
              ) : (emojisQuery.data || []).length === 0 ? (
                <View className="py-12 items-center gap-2">
                  <Smile size={24} color="#71717a" />
                  <Text className="text-sm font-medium text-zinc-400">No custom emojis</Text>
                  <Text className="text-xs text-zinc-500">
                    Upload PNG or GIF emojis above for this Space.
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
                          source={{ uri: resolveSpaceAssetUri(em.imageUrl, serverConfig) || em.imageUrl }}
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

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Modal>
  );
}
