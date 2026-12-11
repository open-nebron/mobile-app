import * as React from 'react';
import { Dimensions, Modal, Pressable, Text, View } from 'react-native';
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
import { useVideoPlayer, VideoView } from 'expo-video';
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
  const player = useVideoPlayer(uri, (p) => {
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={{ width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.72 }}
      contentFit="contain"
      nativeControls
      allowsPictureInPicture
    />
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

  const handleSave = async () => {
    if (!uri || busy) return;
    setBusy(true);
    try {
      const permission = await MediaLibrary.requestPermissionsAsync();
      if (!permission.granted) {
        showToast('Permission Required', 'Allow media library access to save.', 'error');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(uri);
      showToast('Saved', 'Saved to your device gallery.', 'success');
    } catch {
      showToast('Save Failed', 'Could not save media to device.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!uri || busy) return;
    setBusy(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        showToast('Unavailable', 'Sharing is not supported on this device.', 'error');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: mimeType || undefined,
      });
    } catch {
      showToast('Share Failed', 'Could not open share sheet.', 'error');
    } finally {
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
