import * as React from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Sticker, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { stickersApi } from '@/lib/stickers-api';

export default function StickersSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [title, setTitle] = React.useState('');

  const packsQuery = useQuery({
    queryKey: ['my-sticker-packs'],
    queryFn: () => stickersApi.listMyPacks(true),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      stickersApi.createPack({
        title: title.trim(),
        isPublic: true,
      }),
    onSuccess: () => {
      setTitle('');
      void queryClient.invalidateQueries({ queryKey: ['my-sticker-packs'] });
      showToast('Sticker pack created', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Create failed', err.message || 'Could not create sticker pack.', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.deletePack(packId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-sticker-packs'] });
      showToast('Pack deleted', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Delete failed', err.message || 'Could not delete pack.', 'error');
    },
  });

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-900">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
        >
          <ArrowLeft size={18} color="#a1a1aa" />
        </Pressable>
        <View>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Sticker Packs
          </Text>
          <Text className="text-xs text-zinc-500">Manage custom chat & space stickers</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-5" contentContainerStyle={{ paddingBottom: 40, gap: 18 }}>
        <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-3">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Create Sticker Pack
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Pack title (e.g. Reactions)"
            placeholderTextColor="#71717a"
            className="rounded-xl bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
          />
          <Button
            title={createMutation.isPending ? 'Creating...' : 'Create Pack'}
            disabled={!title.trim() || createMutation.isPending}
            onPress={() => createMutation.mutate()}
          />
        </View>

        <View className="gap-2.5">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Your Packs ({(packsQuery.data || []).length})
          </Text>
          {packsQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : (packsQuery.data || []).length === 0 ? (
            <View className="py-12 items-center gap-2">
              <Sticker size={24} color="#71717a" />
              <Text className="text-xs text-zinc-500">No custom sticker packs yet.</Text>
            </View>
          ) : (
            (packsQuery.data || []).map((pack) => (
              <View
                key={pack.id}
                className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-3"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 mr-2">
                    <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {pack.name}
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      {pack.stickers?.length || 0} stickers
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => deleteMutation.mutate(pack.id)}
                    className="p-2 rounded-lg bg-red-500/10"
                  >
                    <Trash2 size={15} color="#f87171" />
                  </Pressable>
                </View>

                {pack.stickers && pack.stickers.length > 0 ? (
                  <View className="flex-row flex-wrap gap-2">
                    {pack.stickers.slice(0, 8).map((st) => (
                      <Image
                        key={st.id}
                        source={{ uri: st.fileUrl }}
                        className="w-12 h-12 rounded-xl bg-zinc-800/40"
                        resizeMode="contain"
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
