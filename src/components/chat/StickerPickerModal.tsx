import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Sticker, X } from 'lucide-react-native';
import { stickersApi } from '@/lib/stickers-api';
import { normalizeMediaUrl } from '@/lib/server-config';
import { useServerStore } from '@/stores/server-store';
import type { StickerItem, StickerPack } from '@/types/chat';

interface StickerPickerModalProps {
  visible: boolean;
  onSelectSticker: (sticker: StickerItem) => void;
  onClose: () => void;
}

export function StickerPickerModal({
  visible,
  onSelectSticker,
  onClose,
}: StickerPickerModalProps) {
  const serverConfig = useServerStore((s) => s.config);
  const [scope, setScope] = React.useState<'mine' | 'trending'>('mine');
  const [selectedPackId, setSelectedPackId] = React.useState<string | null>(null);

  const myPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'mine'],
    queryFn: () => stickersApi.listMyPacks(true),
    enabled: visible,
  });

  const trendingPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'trending'],
    queryFn: () => stickersApi.listTrendingPacks(true),
    enabled: visible && scope === 'trending',
  });

  const packs: StickerPack[] =
    scope === 'mine' ? myPacksQuery.data || [] : trendingPacksQuery.data || [];

  const activePack = React.useMemo(() => {
    if (packs.length === 0) return null;
    return packs.find((p) => p.id === selectedPackId) || packs[0];
  }, [packs, selectedPackId]);

  const loading =
    scope === 'mine' ? myPacksQuery.isLoading : trendingPacksQuery.isLoading;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="h-[62%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden">
          <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Sticker size={18} color="#71717a" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Stickers
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex-row gap-2">
            {([
              { key: 'mine', label: 'My Packs' },
              { key: 'trending', label: 'Trending' },
            ] as const).map((tab) => {
              const active = scope === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => {
                    setScope(tab.key);
                    setSelectedPackId(null);
                  }}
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
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {packs.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="max-h-12 border-b border-zinc-200 dark:border-zinc-800 px-3"
              contentContainerClassName="items-center gap-2"
            >
              {packs.map((pack) => {
                const selected = activePack?.id === pack.id;
                return (
                  <Pressable
                    key={pack.id}
                    onPress={() => setSelectedPackId(pack.id)}
                    className={`px-3 py-1 rounded-full ${
                      selected
                        ? 'bg-zinc-200 dark:bg-zinc-800'
                        : 'bg-transparent'
                    }`}
                  >
                    <Text
                      className={`text-xs font-medium ${
                        selected
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-500'
                      }`}
                    >
                      {pack.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : !activePack || !activePack.stickers?.length ? (
            <View className="flex-1 items-center justify-center px-6 gap-2">
              <Sticker size={32} color="#71717a" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No sticker packs available
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Try switching to Trending packs or create sticker packs on Web.
              </Text>
            </View>
          ) : (
            <FlatList
              data={activePack.stickers}
              numColumns={4}
              keyExtractor={(s) => s.id}
              contentContainerClassName="p-3 gap-2"
              columnWrapperStyle={{ gap: 8 }}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onSelectSticker(item);
                    onClose();
                  }}
                  className="flex-1 aspect-square rounded-2xl bg-zinc-100 dark:bg-zinc-900 p-2 items-center justify-center active:opacity-75"
                >
                  <Image
                    source={{ uri: normalizeMediaUrl(item.fileUrl, serverConfig) }}
                    className="w-full h-full"
                    resizeMode="contain"
                  />
                </Pressable>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
