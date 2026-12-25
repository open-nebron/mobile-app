import * as React from 'react';
import { ActivityIndicator, Dimensions, Modal, Pressable, Text, View } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Download, Share2, X } from 'lucide-react-native';
import { useToast } from '@/components/ui/Toast';

interface MediaViewerProps {
  visible: boolean;
  uri: string | null;
  mimeType?: string | null;
  onClose: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

function VideoPlayerContent({ uri }: { uri: string }) {
  const [buffering, setBuffering] = React.useState(true);
  const player = useVideoPlayer(uri, (p) => {
    // Stream progressively in ~3-5 second chunks instead of buffering the whole video.
    p.bufferOptions = {
      preferredForwardBufferDuration: 5,
      minBufferForPlayback: 2,
    };
    p.play();
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    setBuffering(status === 'loading');
  });

  return (
    <View style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.72, justifyContent: 'center', alignItems: 'center' }}>
      <VideoView
        player={player}
        style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.72 }}
        contentFit="contain"
        nativeControls
        allowsPictureInPicture
      />
      {buffering ? (
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center bg-black/35"
        >
          <ActivityIndicator size="large" color="#ffffff" />
          <Text className="text-xs text-white/85 mt-2">Buffering chunk…</Text>
        </View>
      ) : null}
    </View>
  );
}

function ImageViewerContent({
  uri,
  onClose,
}: {
  uri: string;
  onClose: () => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const resetTransform = () => {
    'worklet';
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedX.value = 0;
    savedY.value = 0;
  };

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1.1) {
        resetTransform();
      } else {
        scale.value = withTiming(2.2);
        savedScale.value = 2.2;
      }
    });

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.max(0.8, Math.min(4, savedScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value < 1) {
        resetTransform();
      } else {
        savedScale.value = scale.value;
      }
    });

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      if (scale.value > 1.05) {
        translateX.value = savedX.value + e.translationX;
        translateY.value = savedY.value + e.translationY;
      } else {
        translateY.value = e.translationY;
      }
    })
    .onEnd((e) => {
      if (scale.value <= 1.05) {
        if (Math.abs(e.translationY) > 110) {
          runOnJS(onClose)();
          return;
        }
        translateY.value = withTiming(0);
      } else {
        savedX.value = translateX.value;
        savedY.value = translateY.value;
      }
    });

  const composed = Gesture.Simultaneous(doubleTap, pinch, pan);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composed}>
      <Animated.Image
        source={{ uri }}
        resizeMode="contain"
        style={[
          { width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.75 },
          animatedStyle,
        ]}
      />
    </GestureDetector>
  );
}

export function MediaViewer({
  visible,
  uri,
  mimeType,
  onClose,
}: MediaViewerProps) {
  const { showToast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const isVideo = Boolean(mimeType?.startsWith('video/'));

  const ensureLocalUri = async (): Promise<{ localUri: string; temp: boolean }> => {
    if (!uri) throw new Error('No media URI');
    if (uri.startsWith('file://')) return { localUri: uri, temp: false };
    const rawExt = mimeType?.split('/')[1]?.split(';')[0]?.toLowerCase() || (isVideo ? 'mp4' : 'jpg');
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt.replace(/[^a-z0-9]/g, '') || (isVideo ? 'mp4' : 'jpg');
    const target = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}nebron-save-${Date.now()}.${ext}`;
    const res = await FileSystem.downloadAsync(uri, target);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Download failed (${res.status})`);
    }
    return { localUri: res.uri, temp: true };
  };

  const handleSave = async () => {
    if (!uri || busy) return;
    setBusy(true);
    let tempUri: string | null = null;
    try {
      // Request write-only permission (works cleanly on Android 10–15 without READ_MEDIA_*).
      const permission = await MediaLibrary.requestPermissionsAsync(true);
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        showToast('Permission Required', 'Allow media library access to save.', 'error');
        return;
      }
      const { localUri, temp } = await ensureLocalUri();
      if (temp) tempUri = localUri;
      await MediaLibrary.saveToLibraryAsync(localUri);
      showToast('Saved', 'Saved to your device gallery.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save media to device.';
      showToast('Save Failed', msg, 'error');
    } finally {
      if (tempUri) {
        await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => undefined);
      }
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!uri || busy) return;
    setBusy(true);
    let tempUri: string | null = null;
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        showToast('Unavailable', 'Sharing is not supported on this device.', 'error');
        return;
      }
      const { localUri, temp } = await ensureLocalUri();
      if (temp) tempUri = localUri;
      await Sharing.shareAsync(localUri, {
        mimeType: mimeType || undefined,
      });
    } catch {
      showToast('Share Failed', 'Could not open share sheet.', 'error');
    } finally {
      if (tempUri) {
        await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => undefined);
      }
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' }}>
        <View className="flex-1 justify-center items-center">
          {uri ? (
            isVideo ? (
              <VideoPlayerContent uri={uri} />
            ) : (
              <ImageViewerContent uri={uri} onClose={onClose} />
            )
          ) : null}
        </View>

        {/* Bottom Action Bar */}
        <View className="flex-row items-center justify-around px-6 pb-8 pt-4 bg-black/70 border-t border-white/10">
          <Pressable
            onPress={() => void handleSave()}
            disabled={busy || !uri}
            className="items-center gap-1 px-4 py-2"
          >
            <Download size={20} color="#ffffff" />
            <Text className="text-xs text-white font-medium">Save</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleShare()}
            disabled={busy || !uri}
            className="items-center gap-1 px-4 py-2"
          >
            <Share2 size={20} color="#ffffff" />
            <Text className="text-xs text-white font-medium">Share</Text>
          </Pressable>

          <Pressable
            onPress={onClose}
            className="items-center gap-1 px-4 py-2"
          >
            <X size={20} color="#ffffff" />
            <Text className="text-xs text-white font-medium">Close</Text>
          </Pressable>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
