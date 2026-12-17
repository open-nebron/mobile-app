import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Globe,
  Lock,
  Share2,
  Sticker,
} from 'lucide-react-native';
import { StickerHoldModal, type ShareStickerPackPayload } from '@/components/chat/StickerHoldModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { normalizeMediaUrl } from '@/lib/server-config';
import type { ShareTarget } from '@/lib/share-utils';
import { stickersApi } from '@/lib/stickers-api';
import { useAppTheme } from '@/lib/theme';
import { useServerStore } from '@/stores/server-store';
import type { StickerItem, StickerMessagePayload } from '@/types/chat';

export default function SharedStickerPackScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette } = useAppTheme();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);

  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [inspectSticker, setInspectSticker] = React.useState<StickerMessagePayload | null>(null);

  const sharedQuery = useQuery({
    queryKey: ['shared-sticker-pack', code],
    queryFn: () => stickersApi.getSharedPack(code!),
    enabled: Boolean(code),
  });

  const saveMutation = useMutation({
    mutationFn: async (currentlySaved: boolean) => {
      if (!sharedQuery.data?.pack || !code) return false;
      if (currentlySaved) {
        await stickersApi.unsavePack(sharedQuery.data.pack.id);
        return false;
      }
      await stickersApi.saveSharedPack(code);
      return true;
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['shared-sticker-pack', code] });
      void queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
      showToast(
        saved ? 'Pack saved to your stickers' : 'Removed from saved packs',
        undefined,
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Pack update failed', err.message, 'error');
    },
  });

  const handleOpenShare = (payload: ShareStickerPackPayload) => {
    setShareTarget({
      kind: 'sticker_pack',
      packId: payload.packId,
      packName: payload.packName,
      shareCode: payload.shareCode,
      stickerCount: payload.stickerCount,
      coverUrl: payload.coverUrl,
    });
  };

  const data = sharedQuery.data;
  const pack = data?.pack;
  const stickers = data?.stickers || [];

  return (
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      <View className="flex-row items-center justify-between gap-2.5 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Back"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text
            numberOfLines={1}
            className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface flex-1"
          >
            {pack?.name || 'Sticker Pack'}
          </Text>
        </View>

        {pack?.isPublic && pack.shareCode ? (
          <Pressable
            onPress={() =>
              handleOpenShare({
                packId: pack.id,
                packName: pack.name,
                shareCode: pack.shareCode!,
                stickerCount: stickers.length,
                coverUrl: pack.coverStickerUrl,
              })
            }
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Share sticker pack"
          >
            <Share2 size={16} color={palette.onSurface} />
          </Pressable>
        ) : null}
      </View>

      {sharedQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : sharedQuery.isError || !pack ? (
        <View className="flex-1 items-center justify-center px-6 gap-2.5">
          <Lock size={34} color={palette.onSurfaceVariant} />
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface text-center">
            Sticker Pack Unavailable
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            {(sharedQuery.error as Error | null)?.message ||
              'This pack may be private or no longer exists.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={stickers}
          numColumns={4}
          keyExtractor={(item: StickerItem) => item.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }}
          columnWrapperStyle={{ gap: 10 }}
          ListHeaderComponent={
            <View className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3 mb-2">
              <View className="flex-row items-center gap-3">
                {pack.coverStickerUrl ? (
                  <Image
                    source={{ uri: normalizeMediaUrl(pack.coverStickerUrl, serverConfig) }}
                    className="w-16 h-16 rounded-xl bg-light-surface-container dark:bg-dark-surface-container"
                    resizeMode="contain"
                  />
                ) : (
                  <View className="w-16 h-16 rounded-xl bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                    <Sticker size={24} color={palette.onSurfaceVariant} />
                  </View>
                )}
                <View className="flex-1 min-w-0 gap-1">
                  <Text
                    numberOfLines={1}
                    className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                  >
                    {pack.name}
                  </Text>
                  {Boolean(pack.description) && (
                    <Text
                      numberOfLines={2}
                      className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      {pack.description}
                    </Text>
                  )}
                  <View className="flex-row items-center gap-2 mt-0.5">
                    <View className="flex-row items-center gap-1">
                      {pack.isPublic ? (
                        <Globe size={12} color={palette.primary} />
                      ) : (
                        <Lock size={12} color={palette.onSurfaceVariant} />
                      )}
                      <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {pack.isPublic ? 'Public Pack' : 'Private Pack'}
                      </Text>
                    </View>
                    <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      · {stickers.length} stickers · {pack.installCount ?? 0} saves
                    </Text>
                  </View>
                </View>
              </View>

              {pack.isPublic && !data.isOwner && (
                <Pressable
                  disabled={saveMutation.isPending}
                  onPress={() => saveMutation.mutate(Boolean(data.isSaved))}
                  className={`rounded-full py-2.5 flex-row items-center justify-center gap-2 ${
                    data.isSaved
                      ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                      : 'bg-light-primary dark:bg-dark-primary'
                  }`}
                >
                  {data.isSaved ? (
                    <BookmarkCheck size={15} color={palette.onSurface} />
                  ) : (
                    <BookmarkPlus size={15} color={palette.onPrimary} />
                  )}
                  <Text
                    className={`text-xs font-semibold ${
                      data.isSaved
                        ? 'text-light-on-surface dark:text-dark-on-surface'
                        : 'text-light-on-primary dark:text-dark-on-primary'
                    }`}
                  >
                    {data.isSaved ? 'Saved to My Picker (Tap to Remove)' : 'Save Pack to My Stickers'}
                  </Text>
                </Pressable>
              )}

              <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tap any sticker to favorite or add it to one of your own packs.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                setInspectSticker({
                  stickerId: item.id,
                  packId: item.packId,
                  fileUrl: item.fileUrl,
                  name: item.name,
                  format: item.format,
                  width: item.width,
                  height: item.height,
                })
              }
              className="flex-1 aspect-square rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-2 items-center justify-center gap-1 active:opacity-75"
            >
              <Image
                source={{ uri: normalizeMediaUrl(item.fileUrl, serverConfig) }}
                className="w-full flex-1"
                resizeMode="contain"
              />
              <Text
                numberOfLines={1}
                className="text-[10px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                :{item.name}:
              </Text>
            </Pressable>
          )}
          ListEmptyComponent={
            <Text className="py-12 text-center text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              This pack doesn't have any stickers yet.
            </Text>
          }
        />
      )}

      <StickerHoldModal
        visible={Boolean(inspectSticker)}
        sticker={inspectSticker}
        onSharePack={handleOpenShare}
        onClose={() => setInspectSticker(null)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Screen>
  );
}
