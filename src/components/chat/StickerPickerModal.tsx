import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkCheck,
  BookmarkPlus,
  Compass,
  Clock,
  Globe,
  Heart,
  Lock,
  Search,
  Settings,
  Share2,
  Sticker,
  X,
} from 'lucide-react-native';
import { StickerHoldModal, type ShareStickerPackPayload } from '@/components/chat/StickerHoldModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useToast } from '@/components/ui/Toast';
import { normalizeMediaUrl } from '@/lib/server-config';
import type { ShareTarget } from '@/lib/share-utils';
import { stickersApi } from '@/lib/stickers-api';
import { useAppTheme } from '@/lib/theme';
import { useServerStore } from '@/stores/server-store';
import type { StickerItem, StickerMessagePayload, StickerPack } from '@/types/chat';

const RECENT_STICKERS_STORAGE_KEY = 'nebron:recent_stickers';

interface StickerPickerModalProps {
  visible: boolean;
  onSelectSticker: (sticker: StickerItem) => void;
  onClose: () => void;
}

type PickerTab = 'favorites' | 'recent' | 'mine' | 'saved' | 'discover';

export function StickerPickerModal({
  visible,
  onSelectSticker,
  onClose,
}: StickerPickerModalProps) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);

  const [scope, setScope] = React.useState<PickerTab>('mine');
  const [selectedPackId, setSelectedPackId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [recentStickers, setRecentStickers] = React.useState<StickerItem[]>([]);
  const [holdSticker, setHoldSticker] = React.useState<StickerMessagePayload | null>(null);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

  React.useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(RECENT_STICKERS_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentStickers(parsed as StickerItem[]);
      })
      .catch(() => undefined);
  }, [visible]);

  const recordRecent = React.useCallback((sticker: StickerItem) => {
    setRecentStickers((prev) => {
      const next = [sticker, ...prev.filter((s) => s.id !== sticker.id)].slice(0, 24);
      AsyncStorage.setItem(RECENT_STICKERS_STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const favoritesQuery = useQuery({
    queryKey: ['sticker-favorites'],
    queryFn: () => stickersApi.listFavorites(),
    enabled: visible,
  });

  const myPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'mine'],
    queryFn: () => stickersApi.listMyPacks(true),
    enabled: visible,
  });

  const savedPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'saved'],
    queryFn: () => stickersApi.listSavedPacks(true),
    enabled: visible && scope === 'saved',
  });

  const trendingPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'trending', searchQuery.trim()],
    queryFn: () => stickersApi.listTrendingPacks(true, searchQuery.trim() || undefined),
    enabled: visible && scope === 'discover',
  });

  const searchStickersQuery = useQuery({
    queryKey: ['sticker-search', searchQuery.trim()],
    queryFn: () => stickersApi.searchStickers(searchQuery.trim(), 48),
    enabled: visible && searchQuery.trim().length > 0,
  });

  const savePackMutation = useMutation({
    mutationFn: async ({ packId, currentlySaved }: { packId: string; currentlySaved: boolean }) => {
      if (currentlySaved) {
        await stickersApi.unsavePack(packId);
        return false;
      }
      await stickersApi.savePack(packId);
      return true;
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
      showToast(saved ? 'Pack saved' : 'Pack removed from saved', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Failed', err.message, 'error');
    },
  });

  const shareMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.sharePack(packId),
    onSuccess: (res) => {
      setShareTarget({
        kind: 'sticker_pack',
        packId: res.pack.id,
        packName: res.pack.name,
        shareCode: res.shareCode,
        stickerCount: res.pack.stickerCount,
        coverUrl: res.pack.coverStickerUrl,
      });
    },
    onError: (err: Error) => {
      showToast('Cannot share pack', err.message, 'error');
    },
  });

  const handlePick = (sticker: StickerItem) => {
    recordRecent(sticker);
    onSelectSticker(sticker);
    onClose();
  };

  const handleHold = (sticker: StickerItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    setHoldSticker({
      stickerId: sticker.id,
      packId: sticker.packId,
      fileUrl: sticker.fileUrl,
      name: sticker.name,
      format: sticker.format,
      width: sticker.width,
      height: sticker.height,
    });
  };

  const handleOpenShareFromHold = (payload: ShareStickerPackPayload) => {
    setShareTarget({
      kind: 'sticker_pack',
      packId: payload.packId,
      packName: payload.packName,
      shareCode: payload.shareCode,
      stickerCount: payload.stickerCount,
      coverUrl: payload.coverUrl,
    });
  };

  const isPackTab = scope === 'mine' || scope === 'saved' || scope === 'discover';
  const packs: StickerPack[] =
    scope === 'mine'
      ? myPacksQuery.data || []
      : scope === 'saved'
        ? savedPacksQuery.data || []
        : scope === 'discover'
          ? trendingPacksQuery.data || []
          : [];

  const activePack = React.useMemo(() => {
    if (packs.length === 0) return null;
    return packs.find((p) => p.id === selectedPackId) || packs[0];
  }, [packs, selectedPackId]);

  const loading =
    searchQuery.trim().length > 0
      ? searchStickersQuery.isLoading
      : scope === 'favorites'
        ? favoritesQuery.isLoading
        : scope === 'mine'
          ? myPacksQuery.isLoading
          : scope === 'saved'
            ? savedPacksQuery.isLoading
            : scope === 'discover'
              ? trendingPacksQuery.isLoading
              : false;

  const flatStickers: StickerItem[] = React.useMemo(() => {
    if (searchQuery.trim().length > 0) {
      return searchStickersQuery.data || [];
    }
    if (scope === 'favorites') {
      return (favoritesQuery.data || []).map((f) => f.sticker);
    }
    if (scope === 'recent') {
      return recentStickers;
    }
    return activePack?.stickers || [];
  }, [
    activePack?.stickers,
    favoritesQuery.data,
    recentStickers,
    scope,
    searchQuery,
    searchStickersQuery.data,
  ]);

  const tabs: Array<{ key: PickerTab; label: string; icon: React.ReactNode }> = [
    {
      key: 'favorites',
      label: 'Favs',
      icon: (
        <Heart
          size={12}
          color={scope === 'favorites' ? palette.onPrimary : palette.onSurfaceVariant}
        />
      ),
    },
    {
      key: 'recent',
      label: 'Recent',
      icon: (
        <Clock
          size={12}
          color={scope === 'recent' ? palette.onPrimary : palette.onSurfaceVariant}
        />
      ),
    },
    {
      key: 'mine',
      label: 'My Packs',
      icon: (
        <Sticker
          size={12}
          color={scope === 'mine' ? palette.onPrimary : palette.onSurfaceVariant}
        />
      ),
    },
    {
      key: 'saved',
      label: 'Saved',
      icon: (
        <BookmarkCheck
          size={12}
          color={scope === 'saved' ? palette.onPrimary : palette.onSurfaceVariant}
        />
      ),
    },
    {
      key: 'discover',
      label: 'Discover',
      icon: (
        <Compass
          size={12}
          color={scope === 'discover' ? palette.onPrimary : palette.onSurfaceVariant}
        />
      ),
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <Pressable className="flex-1" onPress={onClose} />
        <View className="h-[74%] rounded-t-3xl border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface overflow-hidden">
          {/* Header */}
          <View className="px-4 py-3 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Sticker size={18} color={palette.primary} />
              <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Stickers
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => {
                  onClose();
                  router.push('/settings/stickers' as never);
                }}
                className="flex-row items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-1"
              >
                <Settings size={12} color={palette.onSurfaceVariant} />
                <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Manage
                </Text>
              </Pressable>
              <Pressable onPress={onClose} className="p-1">
                <X size={20} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>

          {/* Search input */}
          <View className="px-4 pt-2.5 pb-1.5">
            <View className="flex-row items-center gap-2 rounded-xl bg-light-surface-container dark:bg-dark-surface-container px-3 py-2">
              <Search size={14} color={palette.onSurfaceVariant} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search stickers or packs..."
                placeholderTextColor={palette.onSurfaceVariant}
                className="flex-1 text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')}>
                  <X size={14} color={palette.onSurfaceVariant} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Tabs */}
          {!searchQuery.trim() && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="max-h-11 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 px-4"
              contentContainerStyle={{ alignItems: 'center', gap: 6, paddingBottom: 6 }}
            >
              {tabs.map((tab) => {
                const active = scope === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      setScope(tab.key);
                      setSelectedPackId(null);
                    }}
                    className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary'
                        : 'bg-light-surface-container dark:bg-dark-surface-container'
                    }`}
                  >
                    {tab.icon}
                    <Text
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Pack Strip */}
          {!searchQuery.trim() && isPackTab && packs.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="max-h-12 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 px-3"
              contentContainerStyle={{ alignItems: 'center', gap: 8 }}
            >
              {packs.map((pack) => {
                const selected = activePack?.id === pack.id;
                return (
                  <Pressable
                    key={pack.id}
                    onPress={() => setSelectedPackId(pack.id)}
                    className={`flex-row items-center gap-1.5 px-3 py-1 rounded-full ${
                      selected
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : 'bg-transparent'
                    }`}
                  >
                    {pack.isPublic ? (
                      <Globe size={11} color={selected ? palette.primary : palette.onSurfaceVariant} />
                    ) : (
                      <Lock size={11} color={palette.onSurfaceVariant} />
                    )}
                    <Text
                      className={`text-xs font-medium ${
                        selected
                          ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {pack.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Active Pack Meta Bar (visibility badge, Save Pack, Share Pack) */}
          {!searchQuery.trim() && isPackTab && activePack && (
            <View className="px-4 py-2 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 flex-row items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                {activePack.isPublic ? (
                  <Globe size={12} color={palette.primary} />
                ) : (
                  <Lock size={12} color={palette.onSurfaceVariant} />
                )}
                <Text
                  numberOfLines={1}
                  className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                >
                  {activePack.isPublic
                    ? `Public Pack · ${activePack.stickers?.length ?? 0} stickers`
                    : 'Private Pack (Only you can use)'}
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                {activePack.isPublic && !activePack.isOwner && (
                  <Pressable
                    disabled={savePackMutation.isPending}
                    onPress={() =>
                      savePackMutation.mutate({
                        packId: activePack.id,
                        currentlySaved: Boolean(activePack.isSaved),
                      })
                    }
                    className={`flex-row items-center gap-1 px-2.5 py-1 rounded-full ${
                      activePack.isSaved
                        ? 'bg-light-surface-container dark:bg-dark-surface-container'
                        : 'bg-light-primary dark:bg-dark-primary'
                    }`}
                  >
                    {activePack.isSaved ? (
                      <BookmarkCheck size={12} color={palette.onSurface} />
                    ) : (
                      <BookmarkPlus size={12} color={palette.onPrimary} />
                    )}
                    <Text
                      className={`text-[11px] font-semibold ${
                        activePack.isSaved
                          ? 'text-light-on-surface dark:text-dark-on-surface'
                          : 'text-light-on-primary dark:text-dark-on-primary'
                      }`}
                    >
                      {activePack.isSaved ? 'Saved' : 'Save'}
                    </Text>
                  </Pressable>
                )}
                {activePack.isPublic && (
                  <Pressable
                    disabled={shareMutation.isPending}
                    onPress={() => shareMutation.mutate(activePack.id)}
                    className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                  >
                    <Share2 size={12} color={palette.onSurfaceVariant} />
                    <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Share
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {/* Sticker Grid */}
          {loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="small" color={palette.primary} />
            </View>
          ) : flatStickers.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6 gap-2">
              <Sticker size={32} color={palette.onSurfaceVariant} />
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface text-center">
                {searchQuery.trim()
                  ? 'No matching stickers found'
                  : scope === 'favorites'
                    ? 'No favorite stickers yet'
                    : scope === 'recent'
                      ? 'No recently used stickers'
                      : scope === 'saved'
                        ? 'No saved public packs yet'
                        : 'No stickers here yet'}
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                {searchQuery.trim()
                  ? 'Try another keyword or discover public packs.'
                  : scope === 'favorites'
                    ? 'Hold any sticker in chat or the picker to favorite it.'
                    : 'Browse Discover or create & upload stickers in Settings > Sticker Packs.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={flatStickers}
              numColumns={4}
              keyExtractor={(s) => `${s.packId}-${s.id}`}
              contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 24 }}
              columnWrapperStyle={{ gap: 8 }}
              ListHeaderComponent={
                <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-1 mb-1">
                  Tap to select · Hold for favorites, pack info &amp; sharing
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handlePick(item)}
                  onLongPress={() => handleHold(item)}
                  className="flex-1 aspect-square rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-2 items-center justify-center active:opacity-75"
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

      <StickerHoldModal
        visible={Boolean(holdSticker)}
        sticker={holdSticker}
        onSendSticker={async (sid) => {
          const match = flatStickers.find((s) => s.id === sid);
          if (match) handlePick(match);
        }}
        onSharePack={handleOpenShareFromHold}
        onClose={() => setHoldSticker(null)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Modal>
  );
}
