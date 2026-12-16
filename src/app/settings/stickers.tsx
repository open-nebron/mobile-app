import * as React from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Sticker, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { stickersApi } from '@/lib/stickers-api';
import { useAppTheme } from '@/lib/theme';

export default function StickersSettingsScreen() {
  const { palette } = useAppTheme();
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
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center gap-2.5 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
          accessibilityLabel="Back to Settings"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
          Sticker Packs
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 44, gap: 18 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Create Sticker Pack Form */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-2.5">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Create Sticker Pack
          </Text>
          <View className="flex-row items-center gap-2">
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Pack title (e.g. Synth Moods)"
              placeholderTextColor={palette.onSurfaceVariant}
              className="flex-1 rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 text-xs text-light-on-surface dark:text-dark-on-surface"
            />
            <Pressable
              disabled={!title.trim() || createMutation.isPending}
              onPress={() => createMutation.mutate()}
              className={`px-4 py-2 rounded-full ${
                title.trim() && !createMutation.isPending
                  ? 'bg-light-primary dark:bg-dark-primary active:opacity-85'
                  : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  title.trim() && !createMutation.isPending
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Your Packs List */}
        <View className="gap-2.5">
          <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Your Packs ({(packsQuery.data || []).length})
          </Text>
          {packsQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : (packsQuery.data || []).length === 0 ? (
            <View className="py-12 items-center gap-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <Sticker size={24} color={palette.onSurfaceVariant} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No custom sticker packs yet.
              </Text>
            </View>
          ) : (
            (packsQuery.data || []).map((pack) => (
              <View
                key={pack.id}
                className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3"
              >
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
                      {pack.name}
                    </Text>
                    <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      {pack.stickers?.length || 0} stickers
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => deleteMutation.mutate(pack.id)}
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                    accessibilityLabel={`Delete ${pack.name}`}
                  >
                    <Trash2 size={15} color={palette.error} />
                  </Pressable>
                </View>

                {pack.stickers && pack.stickers.length > 0 ? (
                  <View className="flex-row flex-wrap gap-2">
                    {pack.stickers.slice(0, 8).map((st) => (
                      <Image
                        key={st.id}
                        source={{ uri: st.fileUrl }}
                        className="w-16 h-16 rounded-md bg-light-surface-container dark:bg-dark-surface-container"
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
