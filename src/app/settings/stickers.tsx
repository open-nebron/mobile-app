import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkCheck,
  Globe,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  Share2,
  Sticker,
  Trash2,
  X,
} from 'lucide-react-native';
import { StickerHoldModal, type ShareStickerPackPayload } from '@/components/chat/StickerHoldModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { Screen } from '@/components/ui/Screen';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { normalizeMediaUrl } from '@/lib/server-config';
import type { ShareTarget } from '@/lib/share-utils';
import {
  MAX_STICKER_BYTES,
  resolveStickerMime,
  sanitizeStickerName,
  stickersApi,
} from '@/lib/stickers-api';
import { useAppTheme } from '@/lib/theme';
import type { MobileFileAsset } from '@/lib/upload-helper';
import { useServerStore } from '@/stores/server-store';
import type { StickerMessagePayload, StickerPack } from '@/types/chat';

interface PickedStickerDraft {
  asset: MobileFileAsset;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

export default function StickersSettingsScreen() {
  const { palette } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);

  const [section, setSection] = React.useState<'mine' | 'saved'>('mine');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [createPublic, setCreatePublic] = React.useState(false);

  const [uploadTargetPack, setUploadTargetPack] = React.useState<StickerPack | null>(null);
  const [stickerName, setStickerName] = React.useState('');
  const [pickedSticker, setPickedSticker] = React.useState<PickedStickerDraft | null>(null);
  const [pickError, setPickError] = React.useState<string | null>(null);

  const [editPack, setEditPack] = React.useState<StickerPack | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editPublic, setEditPublic] = React.useState(false);

  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [inspectSticker, setInspectSticker] = React.useState<StickerMessagePayload | null>(null);

  const packsQuery = useQuery({
    queryKey: ['my-sticker-packs'],
    queryFn: () => stickersApi.listMyPacks(true),
  });

  const savedPacksQuery = useQuery({
    queryKey: ['sticker-packs', 'saved'],
    queryFn: () => stickersApi.listSavedPacks(true),
  });

  const invalidateStickerQueries = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['my-sticker-packs'] });
    void queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
    void queryClient.invalidateQueries({ queryKey: ['sticker-favorites'] });
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: () =>
      stickersApi.createPack({
        title: title.trim(),
        description: description.trim() || undefined,
        isPublic: createPublic,
      }),
    onSuccess: (created) => {
      setTitle('');
      setDescription('');
      invalidateStickerQueries();
      showToast(
        created.isPublic ? 'Public pack created' : 'Private pack created',
        created.isPublic ? 'Anyone can discover & save this pack.' : 'Only you can use this pack.',
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Create failed', err.message || 'Could not create sticker pack.', 'error');
    },
  });

  const updatePackMutation = useMutation({
    mutationFn: () => {
      if (!editPack) throw new Error('No pack selected');
      return stickersApi.updatePack(editPack.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        isPublic: editPublic,
      });
    },
    onSuccess: (updated) => {
      invalidateStickerQueries();
      setEditPack(null);
      showToast(
        'Pack updated',
        updated.isPublic ? 'Public & shareable' : 'Private (only you can use)',
        'success'
      );
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not update pack.', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.deletePack(packId),
    onSuccess: () => {
      invalidateStickerQueries();
      showToast('Pack deleted', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Delete failed', err.message || 'Could not delete pack.', 'error');
    },
  });

  const removeSavedMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.unsavePack(packId),
    onSuccess: () => {
      invalidateStickerQueries();
      showToast('Removed from saved packs', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Remove failed', err.message, 'error');
    },
  });

  const shareMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.sharePack(packId),
    onSuccess: (res) => {
      invalidateStickerQueries();
      setShareTarget({
        kind: 'sticker_pack',
        packId: res.pack.id,
        packName: res.pack.name,
        shareCode: res.shareCode,
        stickerCount: res.pack.stickers?.length ?? res.pack.stickerCount,
        coverUrl: res.pack.coverStickerUrl,
      });
    },
    onError: (err: Error) => {
      showToast('Private pack', err.message, 'error');
    },
  });

  const deleteStickerMutation = useMutation({
    mutationFn: ({ packId, stickerId }: { packId: string; stickerId: string }) =>
      stickersApi.deleteSticker(packId, stickerId),
    onSuccess: () => {
      invalidateStickerQueries();
      showToast('Sticker removed', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Delete failed', err.message || 'Could not remove sticker.', 'error');
    },
  });

  const uploadStickerMutation = useMutation({
    mutationFn: async () => {
      if (!uploadTargetPack || !pickedSticker) {
        throw new Error('Select a pack and sticker image first.');
      }
      return stickersApi.uploadSticker(uploadTargetPack.id, {
        name: stickerName,
        asset: {
          ...pickedSticker.asset,
          fileSize: pickedSticker.sizeBytes,
          mimeType: pickedSticker.mimeType,
        },
        width: pickedSticker.width,
        height: pickedSticker.height,
      });
    },
    onSuccess: () => {
      invalidateStickerQueries();
      showToast('Sticker uploaded', `Added to "${uploadTargetPack?.name || 'pack'}".`, 'success');
      closeUploadModal();
    },
    onError: (err: Error) => {
      showToast('Upload failed', err.message || 'Could not upload sticker.', 'error');
    },
  });

  const openUploadModal = (pack: StickerPack) => {
    setUploadTargetPack(pack);
    setStickerName('');
    setPickedSticker(null);
    setPickError(null);
  };

  const closeUploadModal = () => {
    if (uploadStickerMutation.isPending) return;
    setUploadTargetPack(null);
    setStickerName('');
    setPickedSticker(null);
    setPickError(null);
  };

  const openEditModal = (pack: StickerPack) => {
    setEditPack(pack);
    setEditName(pack.name);
    setEditDescription(pack.description || '');
    setEditPublic(Boolean(pack.isPublic));
  };

  const handleSharePack = (pack: StickerPack) => {
    if (!pack.isPublic) {
      showToast(
        'Private pack (Only you)',
        'Edit this pack to switch it to Public before sharing.',
        'error'
      );
      return;
    }
    shareMutation.mutate(pack.id);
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

  const handlePickStickerImage = async () => {
    setPickError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (result.canceled || !result.assets[0]) return;

    const picked = result.assets[0];
    let sizeBytes = picked.fileSize ?? 0;
    if (!sizeBytes) {
      try {
        const info = await FileSystem.getInfoAsync(picked.uri);
        if (info.exists && typeof info.size === 'number') {
          sizeBytes = info.size;
        }
      } catch {
        // Best-effort size fallback
      }
    }

    const baseName = picked.fileName || picked.uri.split('/').pop() || `sticker_${Date.now()}`;
    const stem = baseName.replace(/\.[^.]+$/, '');
    const candidateAsset: MobileFileAsset = {
      uri: picked.uri,
      name: baseName,
      mimeType: picked.mimeType ?? undefined,
      fileSize: sizeBytes || undefined,
    };

    try {
      let alreadyAccepted = false;
      let resolvedMime = 'image/webp';
      try {
        resolvedMime = resolveStickerMime(candidateAsset);
        alreadyAccepted = sizeBytes > 0 && sizeBytes <= MAX_STICKER_BYTES;
      } catch {
        alreadyAccepted = false;
      }

      if (alreadyAccepted) {
        setPickedSticker({
          asset: candidateAsset,
          width: picked.width || 512,
          height: picked.height || 512,
          sizeBytes,
          mimeType: resolvedMime,
        });
      } else {
        const maxDim = Math.max(picked.width || 0, picked.height || 0);
        const resizeAction: ImageManipulator.Action[] =
          maxDim > 512
            ? [
                picked.width >= picked.height
                  ? { resize: { width: 512 } }
                  : { resize: { height: 512 } },
              ]
            : [];

        let converted = await ImageManipulator.manipulateAsync(picked.uri, resizeAction, {
          compress: 0.85,
          format: ImageManipulator.SaveFormat.WEBP,
        });
        let info = await FileSystem.getInfoAsync(converted.uri);
        let convertedSize = info.exists && typeof info.size === 'number' ? info.size : 0;

        if (convertedSize > MAX_STICKER_BYTES) {
          converted = await ImageManipulator.manipulateAsync(
            picked.uri,
            [
              (picked.width || 0) >= (picked.height || 0)
                ? { resize: { width: 384 } }
                : { resize: { height: 384 } },
            ],
            {
              compress: 0.65,
              format: ImageManipulator.SaveFormat.WEBP,
            }
          );
          info = await FileSystem.getInfoAsync(converted.uri);
          convertedSize = info.exists && typeof info.size === 'number' ? info.size : 0;
        }

        if (convertedSize > MAX_STICKER_BYTES) {
          setPickedSticker(null);
          setPickError(
            `Converted sticker is ${(convertedSize / (1024 * 1024)).toFixed(2)} MB. Max sticker size is 1 MB.`
          );
          return;
        }

        const webpName = `${stem || 'sticker'}.webp`;
        setPickedSticker({
          asset: {
            uri: converted.uri,
            name: webpName,
            mimeType: 'image/webp',
            fileSize: convertedSize || undefined,
          },
          width: converted.width || 512,
          height: converted.height || 512,
          sizeBytes: convertedSize || 1024,
          mimeType: 'image/webp',
        });
      }

      if (!stickerName.trim()) {
        const suggested = sanitizeStickerName(stem);
        if (suggested) setStickerName(suggested);
      }
    } catch (err) {
      setPickedSticker(null);
      setPickError((err as Error).message || 'Could not process selected image.');
    }
  };

  const sanitizedInputName = sanitizeStickerName(stickerName);
  const myPacks = packsQuery.data || [];
  const savedPacks = savedPacksQuery.data || [];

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
        {/* Create Sticker Pack Form with Private vs Public selector */}
        <View className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Create Sticker Pack
          </Text>
          <View className="flex-row items-center gap-2">
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Pack title (e.g. Synth Moods)"
              placeholderTextColor={palette.onSurfaceVariant}
              maxLength={50}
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

          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Optional description..."
            placeholderTextColor={palette.onSurfaceVariant}
            maxLength={200}
            className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 text-xs text-light-on-surface dark:text-dark-on-surface"
          />

          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setCreatePublic(false)}
              className={`flex-1 py-2 px-3 rounded-xl flex-row items-center justify-center gap-1.5 ${
                !createPublic
                  ? 'bg-light-primary dark:bg-dark-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container'
              }`}
            >
              <Lock
                size={13}
                color={!createPublic ? palette.onPrimary : palette.onSurfaceVariant}
              />
              <Text
                className={`text-xs font-semibold ${
                  !createPublic
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Private (Only me)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setCreatePublic(true)}
              className={`flex-1 py-2 px-3 rounded-xl flex-row items-center justify-center gap-1.5 ${
                createPublic
                  ? 'bg-light-primary dark:bg-dark-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container'
              }`}
            >
              <Globe
                size={13}
                color={createPublic ? palette.onPrimary : palette.onSurfaceVariant}
              />
              <Text
                className={`text-xs font-semibold ${
                  createPublic
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Public Pack
              </Text>
            </Pressable>
          </View>
          <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {createPublic
              ? 'Public packs can be shared via link, discovered, and saved by anyone.'
              : 'Private packs can only be used by you — others cannot save, copy, or share them.'}
          </Text>
        </View>

        {/* My Packs / Saved Packs Section Switcher */}
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => setSection('mine')}
            className={`flex-1 py-2 rounded-full items-center ${
              section === 'mine'
                ? 'bg-light-primary dark:bg-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                section === 'mine'
                  ? 'text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              My Packs ({myPacks.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSection('saved')}
            className={`flex-1 py-2 rounded-full items-center flex-row justify-center gap-1.5 ${
              section === 'saved'
                ? 'bg-light-primary dark:bg-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
            }`}
          >
            <BookmarkCheck
              size={13}
              color={section === 'saved' ? palette.onPrimary : palette.onSurfaceVariant}
            />
            <Text
              className={`text-xs font-semibold ${
                section === 'saved'
                  ? 'text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Saved Packs ({savedPacks.length})
            </Text>
          </Pressable>
        </View>

        {section === 'mine' ? (
          <View className="gap-2.5">
            {packsQuery.isLoading ? (
              <CardListSkeleton count={3} />
            ) : myPacks.length === 0 ? (
              <View className="py-12 items-center gap-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low">
                <Sticker size={24} color={palette.onSurfaceVariant} />
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No custom sticker packs yet.
                </Text>
              </View>
            ) : (
              myPacks.map((pack) => (
                <View
                  key={pack.id}
                  className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3"
                >
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1 min-w-0 gap-1">
                      <Text
                        className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                        numberOfLines={1}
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
                      <View className="flex-row items-center gap-2 flex-wrap">
                        <View className="flex-row items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2 py-0.5">
                          {pack.isPublic ? (
                            <Globe size={11} color={palette.primary} />
                          ) : (
                            <Lock size={11} color={palette.onSurfaceVariant} />
                          )}
                          <Text className="text-[10px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {pack.isPublic ? 'Public' : 'Private · Only you'}
                          </Text>
                        </View>
                        <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {pack.stickers?.length ?? pack.stickerCount ?? 0} stickers
                          {pack.isPublic && typeof pack.installCount === 'number'
                            ? ` · ${pack.installCount} saves`
                            : ''}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-1.5">
                      <Pressable
                        onPress={() => openUploadModal(pack)}
                        className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary active:opacity-85"
                        accessibilityLabel={`Add sticker to ${pack.name}`}
                      >
                        <Plus size={13} color={palette.onPrimary} />
                        <Text className="text-[11px] font-semibold text-light-on-primary dark:text-dark-on-primary">
                          Add
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => openEditModal(pack)}
                        className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                        accessibilityLabel={`Edit ${pack.name}`}
                      >
                        <Pencil size={14} color={palette.onSurfaceVariant} />
                      </Pressable>

                      <Pressable
                        onPress={() => handleSharePack(pack)}
                        className={`w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80 ${
                          !pack.isPublic ? 'opacity-50' : ''
                        }`}
                        accessibilityLabel={`Share ${pack.name}`}
                      >
                        <Share2 size={14} color={pack.isPublic ? palette.primary : palette.onSurfaceVariant} />
                      </Pressable>

                      <Pressable
                        onPress={() => deleteMutation.mutate(pack.id)}
                        className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                        accessibilityLabel={`Delete ${pack.name}`}
                      >
                        <Trash2 size={15} color={palette.error} />
                      </Pressable>
                    </View>
                  </View>

                  {pack.stickers && pack.stickers.length > 0 ? (
                    <View className="flex-row flex-wrap gap-2">
                      {pack.stickers.map((st) => (
                        <Pressable
                          key={st.id}
                          onPress={() =>
                            setInspectSticker({
                              stickerId: st.id,
                              packId: st.packId,
                              fileUrl: st.fileUrl,
                              name: st.name,
                              format: st.format,
                              width: st.width,
                              height: st.height,
                            })
                          }
                          onLongPress={() => {
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                              () => undefined
                            );
                            setInspectSticker({
                              stickerId: st.id,
                              packId: st.packId,
                              fileUrl: st.fileUrl,
                              name: st.name,
                              format: st.format,
                              width: st.width,
                              height: st.height,
                            });
                          }}
                          className="w-20 rounded-lg bg-light-surface-container dark:bg-dark-surface-container p-1.5 items-center gap-1 relative"
                        >
                          <Image
                            source={{ uri: normalizeMediaUrl(st.fileUrl, serverConfig) }}
                            className="w-14 h-14 rounded-md"
                            resizeMode="contain"
                          />
                          <Text
                            numberOfLines={1}
                            className="text-[10px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          >
                            :{st.name}:
                          </Text>
                          <Pressable
                            disabled={deleteStickerMutation.isPending}
                            onPress={() =>
                              deleteStickerMutation.mutate({ packId: pack.id, stickerId: st.id })
                            }
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center"
                            accessibilityLabel={`Remove sticker ${st.name}`}
                          >
                            <X size={11} color={palette.error} />
                          </Pressable>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Tap Add to upload a photo, PNG, WebP, GIF, or APNG (auto-converts to WebP · max 1 MB).
                    </Text>
                  )}
                </View>
              ))
            )}
          </View>
        ) : (
          <View className="gap-2.5">
            {savedPacksQuery.isLoading ? (
              <CardListSkeleton count={2} />
            ) : savedPacks.length === 0 ? (
              <View className="py-12 items-center gap-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-6">
                <BookmarkCheck size={24} color={palette.onSurfaceVariant} />
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                  No saved public packs yet. Hold a sticker in chat or open Discover in the picker to save packs.
                </Text>
              </View>
            ) : (
              savedPacks.map((pack) => (
                <View
                  key={pack.id}
                  className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-1 min-w-0">
                      <Text
                        numberOfLines={1}
                        className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                      >
                        {pack.name}
                      </Text>
                      <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        Public · {pack.stickers?.length ?? pack.stickerCount ?? 0} stickers
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      <Pressable
                        onPress={() => handleSharePack(pack)}
                        className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                        accessibilityLabel={`Share ${pack.name}`}
                      >
                        <Share2 size={14} color={palette.primary} />
                      </Pressable>
                      <Pressable
                        onPress={() => removeSavedMutation.mutate(pack.id)}
                        className="px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                      >
                        <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Remove
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  {pack.stickers && pack.stickers.length > 0 && (
                    <View className="flex-row flex-wrap gap-2">
                      {pack.stickers.slice(0, 8).map((st) => (
                        <Pressable
                          key={st.id}
                          onPress={() =>
                            setInspectSticker({
                              stickerId: st.id,
                              packId: st.packId,
                              fileUrl: st.fileUrl,
                              name: st.name,
                              format: st.format,
                              width: st.width,
                              height: st.height,
                            })
                          }
                          className="w-16 h-16 rounded-lg bg-light-surface-container dark:bg-dark-surface-container p-1.5 items-center justify-center"
                        >
                          <Image
                            source={{ uri: normalizeMediaUrl(st.fileUrl, serverConfig) }}
                            className="w-full h-full"
                            resizeMode="contain"
                          />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Edit Pack Modal */}
      <Modal
        visible={Boolean(editPack)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditPack(null)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/65">
          <Pressable className="flex-1" onPress={() => setEditPack(null)} />
          <View className="rounded-t-2xl border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface p-5 pb-8 gap-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Edit Sticker Pack
              </Text>
              <Pressable onPress={() => setEditPack(null)} className="p-1">
                <X size={20} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Pack Name
              </Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                maxLength={50}
                placeholder="Pack name"
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Description
              </Text>
              <TextInput
                value={editDescription}
                onChangeText={setEditDescription}
                maxLength={200}
                placeholder="Describe this pack..."
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Visibility
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => setEditPublic(false)}
                  className={`flex-1 py-2.5 rounded-xl flex-row items-center justify-center gap-1.5 ${
                    !editPublic
                      ? 'bg-light-primary dark:bg-dark-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container'
                  }`}
                >
                  <Lock
                    size={13}
                    color={!editPublic ? palette.onPrimary : palette.onSurfaceVariant}
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      !editPublic
                        ? 'text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Private (Only me)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setEditPublic(true)}
                  className={`flex-1 py-2.5 rounded-xl flex-row items-center justify-center gap-1.5 ${
                    editPublic
                      ? 'bg-light-primary dark:bg-dark-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container'
                  }`}
                >
                  <Globe
                    size={13}
                    color={editPublic ? palette.onPrimary : palette.onSurfaceVariant}
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      editPublic
                        ? 'text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Public Pack
                  </Text>
                </Pressable>
              </View>
              <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {editPublic
                  ? 'Anyone can discover, save, and use these stickers via shared links.'
                  : 'Setting a pack to Private disables existing share links and restricts use to only you.'}
              </Text>
            </View>

            <Pressable
              disabled={!editName.trim() || updatePackMutation.isPending}
              onPress={() => updatePackMutation.mutate()}
              className={`rounded-full py-3 items-center justify-center ${
                editName.trim() && !updatePackMutation.isPending
                  ? 'bg-light-primary dark:bg-dark-primary'
                  : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
              }`}
            >
              <Text className="text-sm font-semibold text-light-on-primary dark:text-dark-on-primary">
                {updatePackMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Text>
            </Pressable>
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Add Sticker Modal */}
      <Modal
        visible={Boolean(uploadTargetPack)}
        transparent
        animationType="slide"
        onRequestClose={closeUploadModal}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/65">
          <Pressable className="flex-1" onPress={closeUploadModal} />
          <View className="rounded-t-2xl border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface p-5 pb-8 gap-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 min-w-0 pr-2">
                <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                  Add Sticker
                </Text>
                <Text
                  numberOfLines={1}
                  className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Pack: {uploadTargetPack?.name}
                </Text>
              </View>
              <Pressable onPress={closeUploadModal} className="p-1" accessibilityLabel="Close">
                <X size={20} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => void handlePickStickerImage()}
              className="rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 items-center justify-center gap-2"
            >
              {pickedSticker ? (
                <>
                  <Image
                    source={{ uri: pickedSticker.asset.uri }}
                    className="w-24 h-24 rounded-lg"
                    resizeMode="contain"
                  />
                  <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {pickedSticker.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                    {Math.max(1, Math.round(pickedSticker.sizeBytes / 1024))} KB ·{' '}
                    {pickedSticker.width}x{pickedSticker.height}
                  </Text>
                  <Text className="text-[11px] font-semibold text-light-primary dark:text-dark-primary">
                    Tap to choose another file
                  </Text>
                </>
              ) : (
                <>
                  <ImagePlus size={26} color={palette.primary} />
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Choose sticker image
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    Any photo, PNG, WebP, GIF, or APNG (auto-converts to WebP · max 1 MB)
                  </Text>
                </>
              )}
            </Pressable>

            {pickError ? (
              <Text className="text-xs text-red-500">{pickError}</Text>
            ) : null}

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Sticker shortcode name
              </Text>
              <TextInput
                value={stickerName}
                onChangeText={setStickerName}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                placeholder="e.g. wave or happy1"
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-3 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saved as :{sanitizedInputName || 'name'}: (1-30 lowercase letters or numbers)
              </Text>
            </View>

            <Pressable
              disabled={!pickedSticker || !sanitizedInputName || uploadStickerMutation.isPending}
              onPress={() => uploadStickerMutation.mutate()}
              className={`rounded-full py-3 items-center justify-center flex-row gap-2 ${
                pickedSticker && sanitizedInputName && !uploadStickerMutation.isPending
                  ? 'bg-light-primary dark:bg-dark-primary active:opacity-85'
                  : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
              }`}
            >
              {uploadStickerMutation.isPending ? (
                <ActivityIndicator size="small" color={palette.onPrimary} />
              ) : null}
              <Text
                className={`text-sm font-semibold ${
                  pickedSticker && sanitizedInputName && !uploadStickerMutation.isPending
                    ? 'text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {uploadStickerMutation.isPending ? 'Uploading...' : 'Upload Sticker'}
              </Text>
            </Pressable>
          </View>
        </KeyboardShiftView>
      </Modal>

      <StickerHoldModal
        visible={Boolean(inspectSticker)}
        sticker={inspectSticker}
        onSharePack={handleOpenShareFromHold}
        onClose={() => setInspectSticker(null)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Screen>
  );
}
