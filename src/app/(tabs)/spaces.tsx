import * as React from 'react';
import {
  ActivityIndicator,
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
  Users,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { spacesApi } from '@/lib/spaces-api';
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
      className="mx-4 mb-2.5 flex-row items-center rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 active:opacity-80"
    >
      <SpaceIconBadge space={item} size="lg" />
      <View className="ml-3 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-base font-semibold text-zinc-900 dark:text-zinc-100 shrink"
            numberOfLines={1}
          >
            {item.name}
          </Text>
          {item.verified ? <BadgeCheck size={15} color="#3b82f6" /> : null}
          {item.visibility && item.visibility !== 'public' ? (
            <Lock size={13} color="#71717a" />
          ) : null}
        </View>
        {item.description ? (
          <Text className="mt-0.5 text-xs text-zinc-500" numberOfLines={1}>
            {item.description}
          </Text>
        ) : null}
        <View className="mt-1.5 flex-row items-center gap-2">
          <View className="flex-row items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5">
            <Users size={11} color="#71717a" />
            <Text className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
              {item.memberCount} {item.memberCount === 1 ? 'member' : 'members'}
            </Text>
          </View>
          {item.encryptionEnabled ? (
            <View className="flex-row items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5">
              <Lock size={10} color="#10b981" />
              <Text className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                E2E
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <ChevronRight size={18} color="#71717a" />
    </Pressable>
  );

  return (
    <Screen edges={['top']}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View>
          <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Spaces</Text>
          <Text className="text-xs text-zinc-500">Communities & channels</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/apps' as never)}
            className="flex-row items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-2"
          >
            <Bot size={15} color="#6366f1" />
            <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Apps</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/explore' as never)}
            className="flex-row items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-2"
          >
            <Compass size={15} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setShowJoin(true)}
            className="flex-row items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-2"
          >
            <Ticket size={15} color="#71717a" />
            <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Join</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowCreate(true)}
            className="flex-row items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-2"
          >
            <Plus size={15} color="#71717a" />
            <Text className="text-xs font-semibold text-white dark:text-zinc-900">Create</Text>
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
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={manualRefreshing}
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
              <View className="h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-900 mb-3">
                <Compass size={26} color="#71717a" />
              </View>
              <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                No Spaces yet
              </Text>
              <Text className="mt-1 text-center text-xs text-zinc-500">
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
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="max-h-[85%] rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Create a Space
              </Text>
              <Pressable onPress={() => setShowCreate(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                Template
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2 mb-4"
              >
                <Pressable
                  onPress={() => setTemplateId('blank')}
                  className={`rounded-xl px-3 py-2 ${
                    templateId === 'blank'
                      ? 'bg-zinc-900 dark:bg-zinc-100'
                      : 'bg-zinc-100 dark:bg-zinc-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      templateId === 'blank'
                        ? 'text-white dark:text-zinc-900'
                        : 'text-zinc-700 dark:text-zinc-300'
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
                      className={`rounded-xl px-3 py-2 ${
                        selected
                          ? 'bg-zinc-900 dark:bg-zinc-100'
                          : 'bg-zinc-100 dark:bg-zinc-900'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          selected
                            ? 'text-white dark:text-zinc-900'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {tpl.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Space Name
              </Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g. Nebron Builders"
                placeholderTextColor="#71717a"
                className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
              />

              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Space Icon (optional)
              </Text>
              <View className="flex-row items-center gap-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 p-2.5 mb-3">
                <SpaceIconBadge
                  space={{
                    name: newName || 'Space',
                    iconUrl: newIconAsset?.uri || null,
                  }}
                  size="sm"
                />
                <Pressable
                  onPress={() => void handlePickNewSpaceIcon()}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 py-2 px-3"
                >
                  <ImagePlus size={14} color="#71717a" />
                  <Text className="text-xs font-semibold text-white dark:text-zinc-900">
                    {newIconAsset ? 'Change Icon from Gallery' : 'Pick Icon from Gallery'}
                  </Text>
                </Pressable>
                {newIconAsset ? (
                  <Pressable
                    onPress={() => setNewIconAsset(null)}
                    className="rounded-lg bg-red-500/10 p-2"
                  >
                    <Trash2 size={14} color="#ef4444" />
                  </Pressable>
                ) : null}
              </View>

              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Description (optional)
              </Text>
              <TextInput
                value={newDescription}
                onChangeText={setNewDescription}
                placeholder="What is this community about?"
                placeholderTextColor="#71717a"
                multiline
                className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3 min-h-[72px]"
              />

              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Visibility
              </Text>
              <View className="flex-row gap-2 mb-5">
                {(['public', 'unlisted', 'private'] as SpaceVisibility[]).map((vis) => {
                  const selected = newVisibility === vis;
                  return (
                    <Pressable
                      key={vis}
                      onPress={() => setNewVisibility(vis)}
                      className={`flex-1 rounded-xl py-2 items-center ${
                        selected
                          ? 'bg-zinc-900 dark:bg-zinc-100'
                          : 'bg-zinc-100 dark:bg-zinc-900'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          selected
                            ? 'text-white dark:text-zinc-900'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {vis}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Button
                title={createMutation.isPending ? 'Creating...' : 'Create Space'}
                disabled={!newName.trim() || createMutation.isPending}
                onPress={() => createMutation.mutate()}
              />
            </ScrollView>
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Join Modal */}
      <Modal
        visible={showJoin}
        transparent
        animationType="slide"
        onRequestClose={() => setShowJoin(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Join with Invite
              </Text>
              <Pressable onPress={() => setShowJoin(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Invite Code or URL
            </Text>
            <TextInput
              value={inviteCode}
              onChangeText={setInviteCode}
              placeholder="Paste invite code or link (e.g. aBc123)"
              placeholderTextColor="#71717a"
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-5"
            />

            <Button
              title={joinMutation.isPending ? 'Joining...' : 'Join Space'}
              disabled={!inviteCode.trim() || joinMutation.isPending}
              onPress={() => joinMutation.mutate()}
            />
          </View>
        </KeyboardShiftView>
      </Modal>
    </Screen>
  );
}
