import * as React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Film } from 'lucide-react-native';

function PausedVideoFrame({ videoUrl }: { videoUrl: string }) {
  const player = useVideoPlayer(videoUrl, (p) => {
    p.muted = true;
    p.loop = false;
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
      />
    </View>
  );
}

export function ReelThumbnailPreview({
  thumbnailUrl,
  videoUrl,
  iconSize = 26,
}: {
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
  iconSize?: number;
}) {
  if (thumbnailUrl) {
    return (
      <Image
        source={{ uri: thumbnailUrl }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />
    );
  }

  if (videoUrl) {
    return <PausedVideoFrame videoUrl={videoUrl} />;
  }

  return (
    <View className="flex-1 items-center justify-center bg-zinc-800">
      <Film size={iconSize} color="#a1a1aa" />
    </View>
  );
}
