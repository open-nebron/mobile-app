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
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  ChevronRight,
  FolderPlus,
  Globe,
  Heart,
  Layers,
  Lock,
  Pin,
  PinOff,
  Plus,
  Forward,
  Reply,
  Send,
  Share2,
  ShieldAlert,
  SmilePlus,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { useToast } from '@/components/ui/Toast';
import { CHAT_QUICK_REACTIONS } from '@/lib/chat-markdown';
import { normalizeMediaUrl } from '@/lib/server-config';
import { sanitizeStickerName, stickersApi } from '@/lib/stickers-api';
import { useAppTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth-store';
import { useServerStore } from '@/stores/server-store';
import type { ChatMessage, StickerItem, StickerMessagePayload } from '@/types/chat';

export interface ShareStickerPackPayload {
  packId: string;
  packName: string;
  shareCode: string;
  stickerCount?: number;
  coverUrl?: string | null;
}

export interface StickerHoldModalProps {
  visible: boolean;
  sticker: StickerMessagePayload | null;
  message?: ChatMessage | null;
  canPin?: boolean;
  canDelete?: boolean;
  isStarred?: boolean;
  onReply?: (msg: ChatMessage) => void;
  onForward?: (msg: ChatMessage) => void;
  onToggleReaction?: (msg: ChatMessage, emoji: string) => void;
  onToggleStar?: (msg: ChatMessage) => void;
  onTogglePin?: (msg: ChatMessage) => void;
  onDeleteMessage?: (msg: ChatMessage) => void;
  onReportMessage?: (msg: ChatMessage) => void;
  onSendSticker?: (stickerId: string) => Promise<void> | void;
  onReactWithSticker?: (msg: ChatMessage, stickerId: string) => Promise<void> | void;
  onSharePack?: (payload: ShareStickerPackPayload) => void;
  onClose: () => void;
}

type ModalSubView = 'actions' | 'pack' | 'copy';

export function StickerHoldModal({
  visible,
  sticker,
  message,
  canPin = false,
  canDelete = false,
  isStarred = false,
  onReply,
  onForward,
  onToggleReaction,
  onToggleStar,
  onTogglePin,
  onDeleteMessage,
  onReportMessage,
  onSendSticker,
  onReactWithSticker,
  onSharePack,
  onClose,
}: StickerHoldModalProps) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);
  const currentUserId = useAuthStore((s) => s.user?.userId);

  const [subView, setSubView] = React.useState<ModalSubView>('actions');
  const [copyName, setCopyName] = React.useState('');
  const [newPackName, setNewPackName] = React.useState('');
  const [newPackPublic, setNewPackPublic] = React.useState(false);

  React.useEffect(() => {
    if (visible && sticker) {
      setSubView('actions');
      setCopyName(sanitizeStickerName(sticker.name || 'sticker'));
      setNewPackName('');
      setNewPackPublic(false);
    }
  }, [visible, sticker?.stickerId, sticker?.name]);

  const infoQuery = useQuery({
    queryKey: ['sticker-info', sticker?.stickerId],
    queryFn: () => stickersApi.getStickerInfo(sticker!.stickerId),
    enabled: visible && Boolean(sticker?.stickerId),
  });

  const info = infoQuery.data;

  const packDetailQuery = useQuery({
    queryKey: ['sticker-pack-detail', info?.pack.id],
    queryFn: () => stickersApi.getPack(info!.pack.id),
    enabled: visible && subView === 'pack' && Boolean(info?.canUse && info?.pack.id),
  });

  const myPacksQuery = useQuery({
    queryKey: ['my-sticker-packs', 'shallow'],
    queryFn: () => stickersApi.listMyPacks(false),
    enabled: visible && subView === 'copy',
  });

  const invalidateStickerQueries = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['sticker-info', sticker?.stickerId] });
    void queryClient.invalidateQueries({ queryKey: ['sticker-favorites'] });
    void queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
    void queryClient.invalidateQueries({ queryKey: ['my-sticker-packs'] });
  }, [queryClient, sticker?.stickerId]);

  const favoriteMutation = useMutation({
    mutationFn: async (currentlyFavorited: boolean) => {
      if (!sticker) return false;
      if (currentlyFavorited) {
        await stickersApi.removeFavorite(sticker.stickerId);
        return false;
      }
      await stickersApi.addFavorite(sticker.stickerId);
      return true;
    },
    onSuccess: (added) => {
      invalidateStickerQueries();
      showToast(added ? 'Added to favorites' : 'Removed from favorites', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Favorite failed', err.message, 'error');
    },
  });

  const savePackMutation = useMutation({
    mutationFn: async () => {
      if (!info?.pack) return false;
      if (info.isSaved) {
        await stickersApi.unsavePack(info.pack.id);
        return false;
      }
      await stickersApi.savePack(info.pack.id);
      return true;
    },
    onSuccess: (saved) => {
      invalidateStickerQueries();
      showToast(
        saved ? 'Pack saved to your stickers' : 'Pack removed from saved',
        undefined,
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Pack update failed', err.message, 'error');
    },
  });

  const shareMutation = useMutation({
    mutationFn: async () => {
      if (!info?.pack) throw new Error('Pack unavailable');
      return stickersApi.sharePack(info.pack.id);
    },
    onSuccess: (res) => {
      onClose();
      onSharePack?.({
        packId: res.pack.id,
        packName: res.pack.name,
        shareCode: res.shareCode,
        stickerCount: info?.pack.stickerCount,
        coverUrl: res.pack.coverStickerUrl,
      });
    },
    onError: (err: Error) => {
      showToast('Cannot share pack', err.message, 'error');
    },
  });

  const copyMutation = useMutation({
    mutationFn: async (input: { targetPackId?: string; newPackName?: string }) => {
      if (!sticker) throw new Error('No sticker selected');
      return stickersApi.copyStickerToPack(sticker.stickerId, {
        ...input,
        newPackIsPublic: newPackPublic,
        name: sanitizeStickerName(copyName) || sanitizeStickerName(sticker.name) || 'sticker',
      });
    },
    onSuccess: (res) => {
      invalidateStickerQueries();
      showToast('Sticker saved to pack', `Added to "${res.pack.name}"`, 'success');
      setSubView('actions');
    },
    onError: (err: Error) => {
      showToast('Copy failed', err.message, 'error');
    },
  });

  if (!sticker) return null;

  const isSelfMsg = Boolean(message && currentUserId && message.senderId === currentUserId);
  const stickerUri = normalizeMediaUrl(info?.sticker.fileUrl || sticker.fileUrl, serverConfig);
  const canUse = info ? info.canUse : false;
  const pack = info?.pack;
  const isPrivateOther = Boolean(info && !info.canUse);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <Pressable className="flex-1" onPress={onClose} />
        <View className="max-h-[88%] rounded-t-3xl border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface px-4 pt-3 pb-7">
          <View className="self-center w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant mb-3" />

          {subView === 'pack' ? (
            <View className="gap-3 max-h-[75vh]">
              <View className="flex-row items-center justify-between gap-2">
                <Pressable
                  onPress={() => setSubView('actions')}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                >
                  <ArrowLeft size={16} color={palette.onSurface} />
                </Pressable>
                <View className="flex-1 min-w-0">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface"
                  >
                    {pack?.name || 'Sticker Pack'}
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    {pack?.isPublic ? (
                      <Globe size={11} color={palette.primary} />
                    ) : (
                      <Lock size={11} color={palette.onSurfaceVariant} />
                    )}
                    <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {pack?.isPublic ? 'Public Pack' : 'Private Pack (Only you)'} ·{' '}
                      {packDetailQuery.data?.stickers.length ?? pack?.stickerCount ?? 0} stickers
                    </Text>
                  </View>
                </View>
                {info?.canSavePack && (
                  <Pressable
                    disabled={savePackMutation.isPending}
                    onPress={() => savePackMutation.mutate()}
                    className={`px-3 py-1.5 rounded-full flex-row items-center gap-1 ${
                      info.isSaved
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : 'bg-light-primary dark:bg-dark-primary'
                    }`}
                  >
                    {info.isSaved ? (
                      <BookmarkCheck size={13} color={palette.onSurface} />
                    ) : (
                      <BookmarkPlus size={13} color={palette.onPrimary} />
                    )}
                    <Text
                      className={`text-xs font-semibold ${
                        info.isSaved
                          ? 'text-light-on-surface dark:text-dark-on-surface'
                          : 'text-light-on-primary dark:text-dark-on-primary'
                      }`}
                    >
                      {info.isSaved ? 'Saved' : 'Save Pack'}
                    </Text>
                  </Pressable>
                )}
                {info?.canSharePack && (
                  <Pressable
                    disabled={shareMutation.isPending}
                    onPress={() => shareMutation.mutate()}
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                    accessibilityLabel="Share Pack"
                  >
                    <Share2 size={15} color={palette.onSurface} />
                  </Pressable>
                )}
              </View>

              {packDetailQuery.isLoading ? (
                <View className="py-12 items-center">
                  <ActivityIndicator color={palette.primary} />
                </View>
              ) : (
                <FlatList
                  data={packDetailQuery.data?.stickers || []}
                  numColumns={4}
                  keyExtractor={(item: StickerItem) => item.id}
                  contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
                  columnWrapperStyle={{ gap: 8 }}
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => {
                        if (onSendSticker) {
                          void onSendSticker(item.id);
                          onClose();
                        }
                      }}
                      className="flex-1 aspect-square rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-2 items-center justify-center active:opacity-75"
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
          ) : subView === 'copy' ? (
            <ScrollView className="max-h-[75vh]" showsVerticalScrollIndicator={false}>
              <View className="gap-3.5 pb-4">
                <View className="flex-row items-center justify-between">
                  <Pressable
                    onPress={() => setSubView('actions')}
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                  >
                    <ArrowLeft size={16} color={palette.onSurface} />
                  </Pressable>
                  <Text className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface">
                    Add Sticker to Your Pack
                  </Text>
                  <Pressable onPress={onClose} className="p-1">
                    <X size={18} color={palette.onSurfaceVariant} />
                  </Pressable>
                </View>

                <View className="gap-1">
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Shortcode Name
                  </Text>
                  <TextInput
                    value={copyName}
                    onChangeText={setCopyName}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={30}
                    placeholder="e.g. wave"
                    placeholderTextColor={palette.onSurfaceVariant}
                    className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 text-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </View>

                <View className="gap-1.5">
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Save to Existing Pack
                  </Text>
                  {myPacksQuery.isLoading ? (
                    <ActivityIndicator className="my-4" color={palette.primary} />
                  ) : (myPacksQuery.data || []).length === 0 ? (
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                      You don't have any personal packs yet. Create one below.
                    </Text>
                  ) : (
                    (myPacksQuery.data || []).map((targetPack) => (
                      <Pressable
                        key={targetPack.id}
                        disabled={copyMutation.isPending}
                        onPress={() => copyMutation.mutate({ targetPackId: targetPack.id })}
                        className="flex-row items-center justify-between rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2.5 active:opacity-80"
                      >
                        <View className="flex-row items-center gap-2 flex-1 min-w-0">
                          {targetPack.isPublic ? (
                            <Globe size={14} color={palette.primary} />
                          ) : (
                            <Lock size={14} color={palette.onSurfaceVariant} />
                          )}
                          <Text
                            numberOfLines={1}
                            className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface flex-1"
                          >
                            {targetPack.name}
                          </Text>
                        </View>
                        <Plus size={16} color={palette.primary} />
                      </Pressable>
                    ))
                  )}
                </View>

                <View className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2.5">
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Or Create New Pack
                  </Text>
                  <TextInput
                    value={newPackName}
                    onChangeText={setNewPackName}
                    placeholder="New pack name..."
                    placeholderTextColor={palette.onSurfaceVariant}
                    maxLength={50}
                    className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 text-xs text-light-on-surface dark:text-dark-on-surface"
                  />
                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={() => setNewPackPublic(false)}
                      className={`flex-1 py-1.5 rounded-full flex-row items-center justify-center gap-1 ${
                        !newPackPublic
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container'
                      }`}
                    >
                      <Lock
                        size={12}
                        color={!newPackPublic ? palette.onPrimary : palette.onSurfaceVariant}
                      />
                      <Text
                        className={`text-xs font-semibold ${
                          !newPackPublic
                            ? 'text-light-on-primary dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        Private (Only me)
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setNewPackPublic(true)}
                      className={`flex-1 py-1.5 rounded-full flex-row items-center justify-center gap-1 ${
                        newPackPublic
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-surface-container dark:bg-dark-surface-container'
                      }`}
                    >
                      <Globe
                        size={12}
                        color={newPackPublic ? palette.onPrimary : palette.onSurfaceVariant}
                      />
                      <Text
                        className={`text-xs font-semibold ${
                          newPackPublic
                            ? 'text-light-on-primary dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        Public
                      </Text>
                    </Pressable>
                  </View>
                  <Pressable
                    disabled={!newPackName.trim() || copyMutation.isPending}
                    onPress={() => copyMutation.mutate({ newPackName: newPackName.trim() })}
                    className={`rounded-full py-2.5 items-center ${
                      newPackName.trim() && !copyMutation.isPending
                        ? 'bg-light-primary dark:bg-dark-primary'
                        : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        newPackName.trim()
                          ? 'text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {copyMutation.isPending ? 'Saving...' : 'Create Pack & Save Sticker'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          ) : (
            <ScrollView className="max-h-[78vh]" showsVerticalScrollIndicator={false}>
              <View className="gap-3.5 pb-2">
                {/* Header Sticker Preview + Pack Status */}
                <View className="flex-row items-center gap-3 rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-3">
                  <Image
                    source={{ uri: stickerUri }}
                    className="w-20 h-20 rounded-xl bg-light-surface-container dark:bg-dark-surface-container"
                    resizeMode="contain"
                  />
                  <View className="flex-1 min-w-0 gap-1">
                    <Text
                      numberOfLines={1}
                      className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                    >
                      :{info?.sticker.name || sticker.name}:
                    </Text>
                    {infoQuery.isLoading ? (
                      <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Loading pack details...
                      </Text>
                    ) : (
                      <>
                        <Text
                          numberOfLines={1}
                          className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          Pack: {pack?.name || 'Sticker Pack'}
                        </Text>
                        <View className="flex-row items-center gap-1.5 flex-wrap mt-0.5">
                          <View className="flex-row items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2 py-0.5">
                            {pack?.isPublic ? (
                              <Globe size={11} color={palette.primary} />
                            ) : (
                              <Lock size={11} color={palette.onSurfaceVariant} />
                            )}
                            <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {pack?.isPublic
                                ? 'Public Pack'
                                : info?.isOwner
                                  ? 'Private · Only you'
                                  : 'Private · Creator only'}
                            </Text>
                          </View>
                          {pack?.isPublic && typeof pack.installCount === 'number' && (
                            <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {pack.installCount} saves
                            </Text>
                          )}
                        </View>
                      </>
                    )}
                  </View>
                  <Pressable onPress={onClose} className="p-1 self-start">
                    <X size={18} color={palette.onSurfaceVariant} />
                  </Pressable>
                </View>

                {isPrivateOther && (
                  <View className="flex-row items-center gap-2 rounded-xl bg-light-surface-container dark:bg-dark-surface-container px-3 py-2.5">
                    <Lock size={14} color={palette.onSurfaceVariant} />
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1">
                      This sticker belongs to a Private pack. Only the creator can use, save, copy, or share it.
                    </Text>
                  </View>
                )}

                {/* Primary Sticker Action Pills */}
                {canUse && (
                  <View className="gap-2">
                    <View className="flex-row gap-2">
                      {onSendSticker && (
                        <Pressable
                          onPress={() => {
                            void onSendSticker(sticker.stickerId);
                            onClose();
                          }}
                          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-light-primary dark:bg-dark-primary py-2.5 active:opacity-85"
                        >
                          <Send size={14} color={palette.onPrimary} />
                          <Text className="text-xs font-semibold text-light-on-primary dark:text-dark-on-primary">
                            Send Sticker
                          </Text>
                        </Pressable>
                      )}
                      {message && onReactWithSticker && (
                        <Pressable
                          onPress={() => {
                            void onReactWithSticker(message, sticker.stickerId);
                            onClose();
                          }}
                          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high py-2.5 active:opacity-85"
                        >
                          <SmilePlus size={14} color={palette.onSurface} />
                          <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                            React Back
                          </Text>
                        </Pressable>
                      )}
                    </View>

                    <View className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
                      <Pressable
                        disabled={favoriteMutation.isPending}
                        onPress={() => favoriteMutation.mutate(Boolean(info?.isFavorited))}
                        className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 active:opacity-75"
                      >
                        <View className="flex-row items-center gap-3">
                          <Heart
                            size={16}
                            color={info?.isFavorited ? '#f43f5e' : palette.onSurfaceVariant}
                            fill={info?.isFavorited ? '#f43f5e' : 'transparent'}
                          />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            {info?.isFavorited ? 'Remove from Favorites' : 'Add Sticker to Favorites'}
                          </Text>
                        </View>
                        <ChevronRight size={15} color={palette.onSurfaceVariant} />
                      </Pressable>

                      {info?.canSavePack && (
                        <Pressable
                          disabled={savePackMutation.isPending}
                          onPress={() => savePackMutation.mutate()}
                          className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 active:opacity-75"
                        >
                          <View className="flex-row items-center gap-3">
                            {info.isSaved ? (
                              <BookmarkCheck size={16} color={palette.primary} />
                            ) : (
                              <BookmarkPlus size={16} color={palette.primary} />
                            )}
                            <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                              {info.isSaved
                                ? 'Saved in Your Picker (Remove)'
                                : `Save "${pack?.name}" Pack`}
                            </Text>
                          </View>
                          <ChevronRight size={15} color={palette.onSurfaceVariant} />
                        </Pressable>
                      )}

                      <Pressable
                        onPress={() => setSubView('copy')}
                        className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 active:opacity-75"
                      >
                        <View className="flex-row items-center gap-3">
                          <FolderPlus size={16} color={palette.onSurfaceVariant} />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            Add Sticker to My Pack
                          </Text>
                        </View>
                        <ChevronRight size={15} color={palette.onSurfaceVariant} />
                      </Pressable>

                      <Pressable
                        onPress={() => setSubView('pack')}
                        className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30 active:opacity-75"
                      >
                        <View className="flex-row items-center gap-3">
                          <Layers size={16} color={palette.onSurfaceVariant} />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            View Full Pack ({pack?.stickerCount ?? 0})
                          </Text>
                        </View>
                        <ChevronRight size={15} color={palette.onSurfaceVariant} />
                      </Pressable>

                      {info?.canSharePack ? (
                        <Pressable
                          disabled={shareMutation.isPending}
                          onPress={() => shareMutation.mutate()}
                          className="flex-row items-center justify-between px-4 py-3 active:opacity-75"
                        >
                          <View className="flex-row items-center gap-3">
                            <Share2 size={16} color={palette.primary} />
                            <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                              Share Sticker Pack
                            </Text>
                          </View>
                          <ChevronRight size={15} color={palette.onSurfaceVariant} />
                        </Pressable>
                      ) : info?.isOwner ? (
                        <Pressable
                          onPress={() => {
                            onClose();
                            router.push('/settings/stickers' as never);
                          }}
                          className="flex-row items-center justify-between px-4 py-3 active:opacity-75"
                        >
                          <View className="flex-row items-center gap-3">
                            <Lock size={16} color={palette.onSurfaceVariant} />
                            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Private pack (only you) · Manage in Sticker Settings
                            </Text>
                          </View>
                          <ChevronRight size={15} color={palette.onSurfaceVariant} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                )}

                {/* Chat Message Section when invoked from chat */}
                {message && !message.deleted && (
                  <View className="gap-2.5 pt-1">
                    {onToggleReaction && (
                      <View className="flex-row items-center justify-between rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-2.5 py-2">
                        {CHAT_QUICK_REACTIONS.map((emoji) => (
                          <Pressable
                            key={emoji}
                            onPress={() => {
                              onToggleReaction(message, emoji);
                              onClose();
                            }}
                            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
                          >
                            <Text className="text-lg">{emoji}</Text>
                          </Pressable>
                        ))}
                      </View>
                    )}

                    <View className="rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
                      {onReply && (
                        <Pressable
                          onPress={() => {
                            onReply(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
                        >
                          <Reply size={16} color={palette.onSurfaceVariant} />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            Reply
                          </Text>
                        </Pressable>
                      )}
                      {onForward && canUse && (
                        <Pressable
                          onPress={() => {
                            onForward(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
                        >
                          <Forward size={16} color={palette.onSurfaceVariant} />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            Forward Sticker
                          </Text>
                        </Pressable>
                      )}
                      {onToggleStar && (
                        <Pressable
                          onPress={() => {
                            onToggleStar(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
                        >
                          <Star
                            size={16}
                            color="#f59e0b"
                            fill={isStarred ? '#f59e0b' : 'transparent'}
                          />
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            {isStarred ? 'Unstar' : 'Star'}
                          </Text>
                        </Pressable>
                      )}
                      {canPin && onTogglePin && (
                        <Pressable
                          onPress={() => {
                            onTogglePin(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
                        >
                          {message.pinnedAt ? (
                            <PinOff size={16} color={palette.onSurfaceVariant} />
                          ) : (
                            <Pin size={16} color={palette.onSurfaceVariant} />
                          )}
                          <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                            {message.pinnedAt ? 'Unpin' : 'Pin'}
                          </Text>
                        </Pressable>
                      )}
                      {(isSelfMsg || canDelete) && onDeleteMessage ? (
                        <Pressable
                          onPress={() => {
                            onDeleteMessage(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3"
                        >
                          <Trash2 size={16} color="#ef4444" />
                          <Text className="text-sm font-medium text-red-500">Delete</Text>
                        </Pressable>
                      ) : !isSelfMsg && onReportMessage ? (
                        <Pressable
                          onPress={() => {
                            onReportMessage(message);
                            onClose();
                          }}
                          className="flex-row items-center gap-3 px-4 py-3"
                        >
                          <ShieldAlert size={16} color="#ef4444" />
                          <Text className="text-sm font-medium text-red-500">Report</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
