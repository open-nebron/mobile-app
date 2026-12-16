import * as React from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import {
  BadgeCheck,
  Bot,
  ChevronRight,
  Compass,
  ImagePlus,
  Lock,
  Plus,
  Ticket,
  Trash2,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import type { MobileFileAsset } from '@/lib/upload-helper';
import { useServerStore } from '@/stores/server-store';
import {
  SPACE_TEMPLATE_CATALOG,
  type Space,
  type SpaceTemplateId,
  type SpaceVisibility,
} from '@/types';

export default function SpacesTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);
  const [showCreate, setShowCreate] = React.useState(false);
  const [showJoin, setShowJoin] = React.useState(false);
  const [manualRefreshing, setManualRefreshing] = React.useState(false);

  const [templateId, setTemplateId] = React.useState<SpaceTemplateId | 'blank'>('blank');
  const [newName, setNewName] = React.useState('');
  const [newDescription, setNewDescription] = React.useState('');
  const [newVisibility, setNewVisibility] = React.useState<SpaceVisibility>('public');
  const [newIconAsset, setNewIconAsset] = React.useState<MobileFileAsset | null>(null);
  const [inviteCode, setInviteCode] = React.useState('');

  const handlePickNewSpaceIcon = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setNewIconAsset({
      uri: asset.uri,
      name: asset.fileName,
      mimeType: asset.mimeType,
      fileSize: asset.fileSize,
    });
  };

  const spacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const created =
        templateId !== 'blank'
          ? await spacesApi.createFromTemplate({
              templateId,
              name: newName.trim(),
              description: newDescription.trim() || null,
              visibility: newVisibility,
            })
          : await spacesApi.createSpace({
              name: newName.trim(),
              description: newDescription.trim() || null,
              visibility: newVisibility,
            });
      if (newIconAsset) {
        try {
          const objectKey = await spacesApi.uploadSpaceAsset(
            created.space.id,
            'icon',
            newIconAsset,
            serverConfig
          );
          await spacesApi.editSpace(created.space.id, { iconKey: objectKey });
        } catch {
          // Space was created; ignore optional icon upload error here
        }
      }
      return created;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      setShowCreate(false);
      setTemplateId('blank');
      setNewName('');
      setNewDescription('');
      setNewVisibility('public');
      setNewIconAsset(null);
      showToast('Space created', `Welcome to ${created.space.name}!`, 'success');
      router.push(`/spaces/${created.space.id}`);
    },
    onError: (err: Error) => {
      showToast('Could not create space', err.message || 'Please try again.', 'error');
    },
  });

  const joinMutation = useMutation({
    mutationFn: () => spacesApi.joinViaInvite(inviteCode),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      setShowJoin(false);
      setInviteCode('');
      router.push(`/spaces/${res.space.id}`);
    },
    onError: (err: Error) => {
      showToast('Invalid invite', err.message || 'Could not join space.', 'error');
    },
  });

  const spaces = spacesQuery.data || [];

  const renderSpaceItem = ({ item }: { item: Space }) => (
    <Pressable
      onPress={() => router.push(`/spaces/${item.id}`)}
      className="mx-4 mb-3 flex-row items-center justify-between gap-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/40 p-4 shadow-sm active:opacity-85"
    >
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <SpaceIconBadge space={item} size="lg" />
        <View className="flex-1 min-w-0 gap-1">
          <View className="flex-row items-center gap-1.5 flex-wrap">
            <Text
              className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.verified ? <BadgeCheck size={14} color={shared.infoBlue} /> : null}
            {item.visibility && item.visibility !== 'public' ? (
              <Lock size={13} color={palette.onSurfaceVariant} />
            ) : null}
            {item.encryptionEnabled ? (
              <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                <Text className="font-mono text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  E2E
                </Text>
              </View>
            ) : null}
          </View>
          {item.description ? (
            <Text
              className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
              numberOfLines={1}
            >
              {item.description}
            </Text>
          ) : null}
          <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {item.memberCount.toLocaleString()} {item.memberCount === 1 ? 'member' : 'members'}
          </Text>
        </View>
      </View>
      <ChevronRight size={18} color={palette.onSurfaceVariant} />
    </Pressable>
  );

  return (
    <Screen edges={['top']}>
      {/* Sticky Frosted Header */}
      <View
        style={{ backgroundColor: palette.headerGlassBg }}
        className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
      >
        <View>
          <Text className="text-2xl font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Spaces
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Communities &amp; channels
          </Text>
        </View>

        <View className="flex-row items-center gap-1 rounded-full bg-light-surface-container/80 dark:bg-dark-surface-container/80 p-1">
          <Pressable
            onPress={() => router.push('/apps' as never)}
            accessibilityLabel="Apps"
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-75"
          >
            <Bot size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/explore' as never)}
            accessibilityLabel="Explore Spaces"
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-75"
          >
            <Compass size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setShowJoin(true)}
            accessibilityLabel="Join by invite"
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-75"
          >
            <Ticket size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setShowCreate(true)}
            accessibilityLabel="Create a Space"
            className="w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary items-center justify-center active:opacity-85"
          >
            <Plus size={18} color={palette.onPrimary} />
          </Pressable>
        </View>
      </View>

      {spacesQuery.isLoading ? (
        <CardListSkeleton count={5} />
      ) : (
        <FlatList
          data={spaces}
          keyExtractor={(item) => item.id}
          renderItem={renderSpaceItem}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 108, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
              tintColor={palette.primary}
              onRefresh={async () => {
                setManualRefreshing(true);
                try {
                  await spacesQuery.refetch();
                } finally {
                  setManualRefreshing(false);
                }
              }}
            />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-8 py-16">
              <View className="h-14 w-14 items-center justify-center rounded-lg bg-light-surface-container dark:bg-dark-surface-container mb-3">
                <Compass size={26} color={palette.onSurfaceVariant} />
              </View>
              <Text className="text-base font-semibold text-light-on-surface dark:text-dark-on-surface">
                No Spaces yet
              </Text>
              <Text className="mt-1 text-center text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Create a Space from a template, join with an invite code, or discover public Spaces.
              </Text>
              <View className="mt-5 flex-row gap-3">
                <Button title="Join Invite" variant="secondary" onPress={() => setShowJoin(true)} />
                <Button title="Create Space" onPress={() => setShowCreate(true)} />
              </View>
            </View>
          }
        />
      )}

      {/* Create Space Modal with Web Templates */}
      <Modal
        visible={showCreate}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreate(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/70">
          <View className="max-h-[85%] rounded-t-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant p-5 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                Create a Space
              </Text>
              <Pressable
                onPress={() => setShowCreate(false)}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container-high"
              >
                <X size={18} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
                Template
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 mb-4"
              >
                <Pressable
                  onPress={() => setTemplateId('blank')}
                  className={`rounded-md px-3.5 py-2 ${
                    templateId === 'blank'
                      ? 'bg-light-primary dark:bg-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      templateId === 'blank'
                        ? 'text-white dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Blank
                  </Text>
                </Pressable>
                {SPACE_TEMPLATE_CATALOG.map((tpl) => {
                  const selected = templateId === tpl.id;
                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => setTemplateId(tpl.id)}
                      className={`rounded-md px-3.5 py-2 ${
                        selected
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          selected
                            ? 'text-white dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {tpl.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                Space Name
              </Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g. Nebron Builders"
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface mb-3"
              />

              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                Space Icon (optional)
              </Text>
              <View className="flex-row items-center gap-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low p-2.5 mb-3">
                <SpaceIconBadge
                  space={{
                    name: newName || 'Space',
                    iconUrl: newIconAsset?.uri || null,
                  }}
                  size="sm"
                />
                <Pressable
                  onPress={() => void handlePickNewSpaceIcon()}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-full bg-light-primary dark:bg-dark-primary py-2 px-3"
                >
                  <ImagePlus size={14} color={palette.onPrimary} />
                  <Text className="text-xs font-semibold text-white dark:text-dark-on-primary">
                    {newIconAsset ? 'Change Icon from Gallery' : 'Pick Icon from Gallery'}
                  </Text>
                </Pressable>
                {newIconAsset ? (
                  <Pressable
                    onPress={() => setNewIconAsset(null)}
                    className="rounded-full bg-light-error-container dark:bg-dark-error-container p-2"
                  >
                    <Trash2 size={14} color={palette.error} />
                  </Pressable>
                ) : null}
              </View>

              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                Description (optional)
              </Text>
              <TextInput
                value={newDescription}
                onChangeText={setNewDescription}
                placeholder="What is this community about?"
                placeholderTextColor={palette.onSurfaceVariant}
                multiline
                className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface mb-3 min-h-[72px]"
              />

              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                Visibility
              </Text>
              <View className="flex-row gap-2 mb-5">
                {(['public', 'unlisted', 'private'] as SpaceVisibility[]).map((vis) => {
                  const selected = newVisibility === vis;
                  return (
                    <Pressable
                      key={vis}
                      onPress={() => setNewVisibility(vis)}
                      className={`flex-1 rounded-md py-2 items-center ${
                        selected
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          selected
                            ? 'text-white dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {vis}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="flex-row justify-end gap-2">
                <Pressable
                  onPress={() => setShowCreate(false)}
                  className="px-4 py-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"
                >
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  disabled={!newName.trim() || createMutation.isPending}
                  onPress={() => createMutation.mutate()}
                  className={`px-5 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary ${
                    !newName.trim() || createMutation.isPending ? 'opacity-50' : ''
                  }`}
                >
                  <Text className="text-xs font-semibold text-white dark:text-dark-on-primary">
                    {createMutation.isPending ? 'Creating...' : 'Create'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Join by Invite Modal */}
      <Modal
        visible={showJoin}
        transparent
        animationType="slide"
        onRequestClose={() => setShowJoin(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/70">
          <View className="rounded-t-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant p-5 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                Join by invite
              </Text>
              <Pressable
                onPress={() => setShowJoin(false)}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container-high"
              >
                <X size={18} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            <TextInput
              value={inviteCode}
              onChangeText={setInviteCode}
              placeholder="Paste invite code or nebron.app/i/..."
              placeholderTextColor={palette.onSurfaceVariant}
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 text-sm text-light-on-surface dark:text-dark-on-surface mb-5"
            />

            <View className="flex-row justify-end gap-2">
              <Pressable
                onPress={() => setShowJoin(false)}
                className="px-4 py-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                disabled={!inviteCode.trim() || joinMutation.isPending}
                onPress={() => joinMutation.mutate()}
                className={`px-5 py-2.5 rounded-full bg-light-primary dark:bg-dark-primary ${
                  !inviteCode.trim() || joinMutation.isPending ? 'opacity-50' : ''
                }`}
              >
                <Text className="text-xs font-semibold text-white dark:text-dark-on-primary">
                  {joinMutation.isPending ? 'Joining...' : 'Join Space'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardShiftView>
      </Modal>
    </Screen>
  );
}
