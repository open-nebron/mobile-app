import * as React from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Hash, Megaphone, Volume2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { spacesApi } from '@/lib/spaces-api';
import { useCallStore } from '@/stores/call-store';
import type { SpaceChannel } from '@/types';

export default function SpaceEntryScreen() {
  const { spaceId } = useLocalSearchParams<{ spaceId: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const detailQuery = useQuery({
    queryKey: ['space', spaceId],
    queryFn: () => spacesApi.getSpaceDetail(spaceId!),
    enabled: Boolean(spaceId),
  });

  React.useEffect(() => {
    const channels = detailQuery.data?.channels;
    if (!spaceId || !channels || channels.length === 0) return;
    const sorted = [...channels].sort((a, b) => a.position - b.position);
    const firstText =
      sorted.find((c) => c.conversationId && (c.kind === 'text' || c.kind === 'announcement')) ||
      sorted.find((c) => c.conversationId);
    if (firstText) {
      router.replace(`/spaces/${spaceId}/channels/${firstText.id}`);
    }
  }, [detailQuery.data, router, spaceId]);

  const renderChannel = ({ item }: { item: SpaceChannel }) => {
    const Icon = item.kind === 'voice' ? Volume2 : item.kind === 'announcement' ? Megaphone : Hash;
    return (
      <Pressable
        onPress={() => {
          if (item.kind === 'voice' && spaceId) {
            void useCallStore
              .getState()
              .joinSpaceVoice({
                spaceId,
                spaceName: detailQuery.data?.space.name || 'Space',
                channelId: item.id,
                channelName: item.name,
              })
              .catch((err: Error) => {
                showToast(
                  'Voice Unavailable',
                  err.message || 'Could not join voice channel.',
                  'error'
                );
              });
            return;
          }
          router.replace(`/spaces/${spaceId}/channels/${item.id}`);
        }}
        className="mx-4 mb-2 flex-row items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-3"
      >
        <Icon size={18} color="#71717a" />
        <View className="flex-1">
          <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.name}</Text>
          {item.topic ? (
            <Text className="text-xs text-zinc-500" numberOfLines={1}>
              {item.topic}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  if (detailQuery.isLoading) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator />
      </Screen>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <Screen className="items-center justify-center px-6">
        <Text className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Could not load Space
        </Text>
        <Text className="mt-1 text-xs text-zinc-500 text-center">
          {(detailQuery.error as Error)?.message || 'Space unavailable.'}
        </Text>
        <Button title="Back to Spaces" className="mt-4" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
          {detailQuery.data.space.name}
        </Text>
      </View>
      <FlatList
        data={[...detailQuery.data.channels].sort((a, b) => a.position - b.position)}
        keyExtractor={(c) => c.id}
        renderItem={renderChannel}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="items-center py-16 px-6">
            <Text className="text-sm text-zinc-500">No channels in this Space yet.</Text>
          </View>
        }
      />
    </Screen>
  );
}
