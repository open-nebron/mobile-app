import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Audio, type AVPlaybackStatus } from 'expo-av';
import { Pause, Play } from 'lucide-react-native';

interface AudioPlayerProps {
  uri: string;
}

const SPEED_STEPS = [1, 1.5, 2] as const;
const WAVEFORM_BARS = Array.from({ length: 24 }, (_, i) =>
  0.25 + 0.6 * Math.abs(Math.sin((i + 1) * 0.7))
);

function formatMillis(ms: number): string {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioPlayer({ uri }: AudioPlayerProps) {
  const soundRef = React.useRef<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [positionMs, setPositionMs] = React.useState(0);
  const [durationMs, setDurationMs] = React.useState(0);
  const [speedIndex, setSpeedIndex] = React.useState(0);

  const speed = SPEED_STEPS[speedIndex] ?? 1;

  React.useEffect(() => {
    return () => {
      if (soundRef.current) {
        void soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
    };
  }, [uri]);

  const onPlaybackStatusUpdate = React.useCallback((status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    setIsPlaying(status.isPlaying);
    setPositionMs(status.positionMillis ?? 0);
    setDurationMs(status.durationMillis ?? 0);
    if (status.didJustFinish) {
      setIsPlaying(false);
      setPositionMs(0);
    }
  }, []);

  const ensureLoaded = async (): Promise<Audio.Sound | null> => {
    if (soundRef.current) return soundRef.current;
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: false, rate: speed, shouldCorrectPitch: true },
        onPlaybackStatusUpdate
      );
      soundRef.current = sound;
      return sound;
    } catch {
      return null;
    }
  };

  const togglePlay = async () => {
    const sound = await ensureLoaded();
    if (!sound) return;
    if (isPlaying) {
      await sound.pauseAsync();
    } else {
      await sound.setRateAsync(speed, true);
      await sound.playAsync();
    }
  };

  const handleSeekRatio = async (ratio: number) => {
    const sound = await ensureLoaded();
    if (!sound || !durationMs) return;
    const target = Math.max(0, Math.min(durationMs, Math.round(ratio * durationMs)));
    await sound.setPositionAsync(target);
    setPositionMs(target);
  };

  const cycleSpeed = async () => {
    const nextIdx = (speedIndex + 1) % SPEED_STEPS.length;
    const nextSpeed = SPEED_STEPS[nextIdx] ?? 1;
    setSpeedIndex(nextIdx);
    if (soundRef.current) {
      await soundRef.current.setRateAsync(nextSpeed, true).catch(() => {});
    }
  };

  const progress = durationMs > 0 ? positionMs / durationMs : 0;

  return (
    <View className="flex-row items-center gap-2.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 px-3 py-2 mb-1 w-64">
      <Pressable
        onPress={() => void togglePlay()}
        className="w-8 h-8 rounded-full bg-blue-600 items-center justify-center"
      >
        {isPlaying ? (
          <Pause size={15} color="#ffffff" />
        ) : (
          <Play size={15} color="#ffffff" />
        )}
      </Pressable>

      <View className="flex-1">
        <View className="flex-row items-center gap-0.5 h-6">
          {WAVEFORM_BARS.map((peak, idx) => {
            const active = (idx + 1) / WAVEFORM_BARS.length <= progress;
            return (
              <Pressable
                key={idx}
                onPress={() => void handleSeekRatio(idx / WAVEFORM_BARS.length)}
                className="flex-1 h-full justify-center items-center"
              >
                <View
                  style={{ height: `${Math.round(peak * 100)}%` }}
                  className={`w-1 rounded-full ${
                    active ? 'bg-blue-500' : 'bg-zinc-400/50'
                  }`}
                />
              </Pressable>
            );
          })}
        </View>
        <View className="flex-row justify-between mt-0.5">
          <Text className="text-[10px] text-zinc-500">
            {formatMillis(positionMs)}
          </Text>
          <Text className="text-[10px] text-zinc-500">
            {formatMillis(durationMs)}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => void cycleSpeed()}
        className="px-1.5 py-0.5 rounded border border-zinc-400/50"
      >
        <Text className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
          {speed}x
        </Text>
      </Pressable>
    </View>
  );
}
