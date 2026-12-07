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
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Camera, Film, ImagePlus, Plus, Trash2, X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { storiesApi } from '@/lib/stories-api';
import type { MobileFileAsset } from '@/lib/upload-helper';

interface StoryDraftSlide {
  id: string;
  asset: MobileFileAsset;
  mediaType: 'image' | 'video';
  caption: string;
}

const CAPTION_COLORS = ['#ffffff', '#f43f5e', '#fbbf24', '#10b981', '#38bdf8', '#a855f7'];

function StoryVideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: '100%' }}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

export function StoryComposerModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { showToast } = useToast();
  const [slides, setSlides] = React.useState<StoryDraftSlide[]>([]);
  const [activeIdx, setActiveIdx] = React.useState(0);
  const [captionColor, setCaptionColor] = React.useState('#ffffff');
  const [publishing, setPublishing] = React.useState(false);
  const [progressLabel, setProgressLabel] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!visible) {
      setSlides([]);
      setActiveIdx(0);
      setCaptionColor('#ffffff');
      setPublishing(false);
      setProgressLabel(null);
      setErrorMsg(null);
    }
  }, [visible]);

  const activeSlide = slides[activeIdx] ?? null;

  const appendAssets = (picked: ImagePicker.ImagePickerAsset[]) => {
    const mapped: StoryDraftSlide[] = picked.map((a, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      asset: {
        uri: a.uri,
        name: a.fileName,
        mimeType: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'),
        fileSize: a.fileSize,
      },
      mediaType: a.type === 'video' || (a.mimeType || '').startsWith('video/') ? 'video' : 'image',
      caption: '',
    }));

    setSlides((prev) => {
      const next = [...prev, ...mapped];
      if (prev.length === 0 && next.length > 0) setActiveIdx(0);
      else if (mapped.length > 0) setActiveIdx(prev.length);
      return next;
    });
  };

  const pickFromLibrary = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      videoMaxDuration: 15,
      quality: 0.85,
    });
    if (!result.canceled && result.assets.length > 0) {
      appendAssets(result.assets);
    }
  };

  const captureFromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showToast('Permission required', 'Allow camera access to capture a story.', 'error');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      videoMaxDuration: 15,
      quality: 0.85,
    });
    if (!result.canceled && result.assets.length > 0) {
      appendAssets(result.assets);
    }
  };

  const updateCaption = (text: string) => {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === activeIdx ? { ...s, caption: text } : s))
    );
  };

  const removeSlide = (idxToRemove: number) => {
    setSlides((prev) => {
      const next = prev.filter((_, i) => i !== idxToRemove);
      if (activeIdx >= next.length) {
        setActiveIdx(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const handlePublish = async () => {
    if (slides.length === 0 || publishing) return;
    setErrorMsg(null);
    setPublishing(true);
    try {
      for (let i = 0; i < slides.length; i += 1) {
        setProgressLabel(`Uploading ${i + 1}/${slides.length}...`);
        const slide = slides[i];
        await storiesApi.publishStoryAsset(slide.asset, slide.caption.trim() || null);
      }
      showToast(
        slides.length > 1 ? 'Stories published' : 'Story published',
        'Visible to your followers for 24 hours.',
        'success'
      );
      onCreated();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not publish story.';
      setErrorMsg(msg);
      showToast('Upload failed', msg, 'error');
    } finally {
      setPublishing(false);
      setProgressLabel(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: '#000000' }}>
        <KeyboardShiftView mode="modal" className="bg-black">
        {/* Top Header */}
        <View className="pt-12 pb-3 px-4 flex-row items-center justify-between border-b border-zinc-800 bg-zinc-950">
          <Pressable disabled={publishing} onPress={onClose} className="p-1.5">
            <X size={20} color="#e4e4e7" />
          </Pressable>
          <Text className="text-base font-bold text-white">New Story</Text>
          <Button
            title={progressLabel || (publishing ? 'Posting...' : 'Share')}
            size="sm"
            disabled={slides.length === 0 || publishing}
            loading={publishing}
            onPress={() => {
              void handlePublish();
            }}
          />
        </View>

        {/* Preview Canvas */}
        <View className="flex-1 bg-zinc-950 items-center justify-center relative">
          {activeSlide ? (
            <>
              {activeSlide.mediaType === 'video' ? (
                <StoryVideoPreview key={activeSlide.id} uri={activeSlide.asset.uri} />
              ) : (
                <Image
                  source={{ uri: activeSlide.asset.uri }}
                  className="w-full h-full"
                  resizeMode="contain"
                />
              )}

              {/* Live Caption Preview Badge */}
              {activeSlide.caption.trim() ? (
                <View className="absolute bottom-6 left-6 right-6 items-center pointer-events-none">
                  <View className="rounded-2xl bg-black/65 px-4 py-2">
                    <Text
                      style={{ color: captionColor }}
                      className="text-sm font-semibold text-center"
                    >
                      {activeSlide.caption}
                    </Text>
                  </View>
                </View>
              ) : null}

              <Pressable
                disabled={publishing}
                onPress={() => removeSlide(activeIdx)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/70 items-center justify-center border border-white/15"
                accessibilityLabel="Remove slide"
              >
                <Trash2 size={16} color="#ef4444" />
              </Pressable>
            </>
          ) : (
            <View className="px-6 items-center gap-4">
              <Text className="text-base font-bold text-white text-center">
                Share a moment to your story
              </Text>
              <Text className="text-xs text-zinc-400 text-center">
                Photos or videos up to 15s disappear after 24 hours.
              </Text>
              <View className="flex-row gap-3 pt-2">
                <Pressable
                  onPress={() => {
                    void pickFromLibrary();
                  }}
                  className="flex-row items-center gap-2 rounded-2xl bg-zinc-900 border border-zinc-700 px-4 py-3"
                >
                  <ImagePlus size={18} color="#3b82f6" />
                  <Text className="text-sm font-semibold text-white">Gallery</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void captureFromCamera();
                  }}
                  className="flex-row items-center gap-2 rounded-2xl bg-zinc-900 border border-zinc-700 px-4 py-3"
                >
                  <Camera size={18} color="#10b981" />
                  <Text className="text-sm font-semibold text-white">Camera</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* Bottom Controls: Error, Slide Queue, Color Picker, Caption Input */}
        {activeSlide ? (
          <View className="border-t border-zinc-800 bg-zinc-950 px-4 py-3 pb-6 gap-3">
            {errorMsg ? (
              <View className="rounded-xl bg-red-500/15 border border-red-500/40 px-3 py-2 flex-row items-center justify-between gap-2">
                <Text className="text-xs text-red-400 flex-1">{errorMsg}</Text>
                <Pressable onPress={() => setErrorMsg(null)}>
                  <X size={14} color="#f87171" />
                </Pressable>
              </View>
            ) : null}
            {/* Multi-slide strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 items-center"
            >
              {slides.map((s, idx) => (
                <Pressable
                  key={s.id}
                  onPress={() => setActiveIdx(idx)}
                  className={`w-12 h-16 rounded-xl overflow-hidden border-2 ${
                    idx === activeIdx ? 'border-white' : 'border-zinc-700 opacity-70'
                  }`}
                >
                  {s.mediaType === 'video' ? (
                    <View className="flex-1 bg-zinc-800 items-center justify-center">
                      <Film size={16} color="#ffffff" />
                    </View>
                  ) : (
                    <Image source={{ uri: s.asset.uri }} className="w-full h-full" resizeMode="cover" />
                  )}
                </Pressable>
              ))}

              <Pressable
                disabled={publishing}
                onPress={() => {
                  void pickFromLibrary();
                }}
                className="w-12 h-16 rounded-xl border border-dashed border-zinc-700 bg-zinc-900 items-center justify-center"
                accessibilityLabel="Add slide"
              >
                <Plus size={18} color="#a1a1aa" />
              </Pressable>
            </ScrollView>

            {/* Caption color dots */}
            <View className="flex-row items-center gap-2.5">
              <Text className="text-[11px] font-medium text-zinc-400">Text</Text>
              {CAPTION_COLORS.map((hex) => (
                <Pressable
                  key={hex}
                  onPress={() => setCaptionColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-full border-2 ${
                    captionColor === hex ? 'border-blue-500 scale-110' : 'border-zinc-700'
                  }`}
                />
              ))}
            </View>

            <TextInput
              value={activeSlide.caption}
              onChangeText={updateCaption}
              placeholder="Add a caption..."
              placeholderTextColor="#71717a"
              maxLength={220}
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white"
            />
          </View>
        ) : null}
        </KeyboardShiftView>
      </SafeAreaProvider>
    </Modal>
  );
}
