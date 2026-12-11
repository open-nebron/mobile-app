import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';

interface AudioPlayerProps {
  uri: string;
}

const SPEED_STEPS = [1, 1.5, 2] as const;
const WAVEFORM_BARS = Array.from({ length: 24 }, (_, i) =>
  0.25 + 0.6 * Math.abs(Math.sin((i + 1) * 0.7))
);

function formatSeconds(seconds: number): string {
  const totalSecs = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioPlayer({ uri }: AudioPlayerProps) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const [speedIndex, setSpeedIndex] = React.useState(0);

  const speed = SPEED_STEPS[speedIndex] ?? 1;
  const isPlaying = Boolean(status.playing);
  const currentTime = Number(status.currentTime || 0);
  const duration = Number(status.duration || 0);

  const togglePlay = () => {
    if (isPlaying) {
      player.pause();
    } else {
      player.setPlaybackRate(speed);
      player.play();
    }
  };

  const handleSeekRatio = (ratio: number) => {
    if (!duration) return;
    const target = Math.max(0, Math.min(duration, ratio * duration));
    void player.seekTo(target);
  };

  const cycleSpeed = () => {
    const nextIdx = (speedIndex + 1) % SPEED_STEPS.length;
    const nextSpeed = SPEED_STEPS[nextIdx] ?? 1;
    setSpeedIndex(nextIdx);
    player.setPlaybackRate(nextSpeed);
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <View className="flex-row items-center gap-2.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 px-3 py-2 mb-1 w-64">
      <Pressable
        onPress={togglePlay}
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
                onPress={() => handleSeekRatio(idx / WAVEFORM_BARS.length)}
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
            {formatSeconds(currentTime)}
          </Text>
          <Text className="text-[10px] text-zinc-500">
            {formatSeconds(duration)}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={cycleSpeed}
        className="px-1.5 py-0.5 rounded border border-zinc-400/50"
      >
        <Text className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
          {speed}x
        </Text>
      </Pressable>
    </View>
  );
}
