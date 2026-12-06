import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  ChevronRight,
  Compass,
  Lock,
  Plus,
  Ticket,
  Users,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { spacesApi } from '@/lib/spaces-api';
import type { Space, SpaceVisibility } from '@/types';

export default function SpacesTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [showCreate, setShowCreate] = React.useState(false);
  const [showJoin, setShowJoin] = React.useState(false);

  const [newName, setNewName] = React.useState('');
  const [newDescription, setNewDescription] = React.useState('');
  const [newVisibility, setNewVisibility] = React.useState<SpaceVisibility>('public');
  const [inviteCode, setInviteCode] = React.useState('');

  const spacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      spacesApi.createSpace({
        name: newName.trim(),
        description: newDescription.trim() || null,
        visibility: newVisibility,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
      setShowCreate(false);
      setNewName('');
      setNewDescription('');
      setNewVisibility('public');
      router.push(`/spaces/${created.space.id}`);
    },
    onError: (err: Error) => {
      showToast('Could not create space', err.message || 'Please try again.', 'error');
    },
  });

  const joinMutation = useMutation({
    mutationFn: () => {
      const cleaned = inviteCode.trim().split('/').pop() || inviteCode.trim();
      return spacesApi.joinViaInvite(cleaned);
    },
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
      <Avatar
        uri={item.iconUrl || null}
        name={item.name}
        size="lg"
        className="rounded-2xl"
      />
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
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={spaces}
          keyExtractor={(item) => item.id}
          renderItem={renderSpaceItem}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={spacesQuery.isRefetching}
              onRefresh={() => {
                void spacesQuery.refetch();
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
                Create a Space for your community or join one with an invite code.
              </Text>
              <View className="mt-5 flex-row gap-3">
                <Button title="Join Invite" variant="secondary" onPress={() => setShowJoin(true)} />
                <Button title="Create Space" onPress={() => setShowCreate(true)} />
              </View>
            </View>
          }
        />
      )}

      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <View className="flex-1 justify-end bg-black/50">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Create a Space</Text>
              <Pressable onPress={() => setShowCreate(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Space Name
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g. Nebron Builders"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
            />

            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Description (optional)
            </Text>
            <TextInput
              value={newDescription}
              onChangeText={setNewDescription}
              placeholder="What is this community about?"
              placeholderTextColor="#71717a"
              multiline
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3 min-h-[72px]"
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
                    className={`flex-1 rounded-xl border py-2 items-center ${
                      selected
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold capitalize ${
                        selected ? 'text-white dark:text-zinc-900' : 'text-zinc-600 dark:text-zinc-400'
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
          </View>
        </View>
      </Modal>

      <Modal visible={showJoin} transparent animationType="slide" onRequestClose={() => setShowJoin(false)}>
        <View className="flex-1 justify-end bg-black/50">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Join with Invite</Text>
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
              placeholder="Paste invite code (e.g. aBc123)"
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
        </View>
      </Modal>
    </Screen>
  );
}
