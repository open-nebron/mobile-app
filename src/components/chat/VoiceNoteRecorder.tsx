import * as React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { Mic, Send, Trash2 } from 'lucide-react-native';
import { useToast } from '@/components/ui/Toast';
import { useAppTheme } from '@/lib/theme';

interface VoiceNoteRecorderProps {
  disabled?: boolean;
  onSend: (params: { uri: string; fileSize: number; mimeType: string }) => Promise<void>;
  onRecordingChange?: (recording: boolean) => void;
}

const BAR_COUNT = 20;

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VoiceNoteRecorder({
  disabled,
  onSend,
  onRecordingChange,
}: VoiceNoteRecorderProps) {
  const { palette } = useAppTheme();
  const { showToast } = useToast();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const state = useAudioRecorderState(recorder, 180);

  const [busy, setBusy] = React.useState(false);
  const [levels, setLevels] = React.useState<number[]>(() => Array(BAR_COUNT).fill(0.2));
  const cancelledRef = React.useRef(false);

  React.useEffect(() => {
    if (!state.isRecording) return;
    // Normalize dBFS metering (-60..0) into 0.16..1.0 waveform bars, with gentle motion fallback.
    const rawDb = typeof state.metering === 'number' ? state.metering : -28;
    const norm = Math.max(
      0.16,
      Math.min(1, Number.isFinite(rawDb) ? (rawDb + 55) / 50 : 0.35)
    );
    setLevels((prev) => [...prev.slice(1), norm]);
  }, [state.isRecording, state.durationMillis, state.metering]);

  React.useEffect(() => {
    onRecordingChange?.(Boolean(state.isRecording));
  }, [state.isRecording, onRecordingChange]);

  const resetAudioMode = async () => {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => undefined);
  };

  const handleStart = async () => {
    if (disabled || busy || state.isRecording) return;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        showToast('Microphone needed', 'Allow microphone permission to record voice notes.', 'error');
        return;
      }
      cancelledRef.current = false;
      setLevels(Array(BAR_COUNT).fill(0.2));
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    } catch {
      await resetAudioMode();
      showToast('Recording failed', 'Could not start voice recording.', 'error');
    }
  };

  const handleCancel = async () => {
    if (!state.isRecording) return;
    cancelledRef.current = true;
    try {
      await recorder.stop();
    } catch {
      // Ignore stop error on cancel
    } finally {
      await resetAudioMode();
      setLevels(Array(BAR_COUNT).fill(0.2));
      onRecordingChange?.(false);
    }
  };

  const handleSend = async () => {
    if (!state.isRecording || busy) return;
    cancelledRef.current = false;
    setBusy(true);
    try {
      await recorder.stop();
      await resetAudioMode();
      const uri = recorder.uri;
      if (!uri || cancelledRef.current) return;
      const info = await FileSystem.getInfoAsync(uri);
      const fileSize =
        info.exists && typeof info.size === 'number' && info.size > 0 ? info.size : 4096;
      if (fileSize < 512) {
        showToast('Too short', 'Hold or speak a little longer to send a voice note.');
        return;
      }
      await onSend({ uri, fileSize, mimeType: 'audio/mp4' });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (err) {
      showToast(
        'Voice note failed',
        err instanceof Error ? err.message : 'Could not send voice note.',
        'error'
      );
    } finally {
      setBusy(false);
      setLevels(Array(BAR_COUNT).fill(0.2));
      onRecordingChange?.(false);
    }
  };

  if (busy) {
    return (
      <View className="flex-row items-center gap-2 rounded-full bg-indigo-500/15 px-3 py-1.5">
        <ActivityIndicator size="small" color="#818cf8" />
        <Text className="text-xs font-semibold text-indigo-300">Sending…</Text>
      </View>
    );
  }

  if (state.isRecording) {
    return (
      <View className="flex-1 flex-row items-center gap-2.5 rounded-full bg-red-500/12 border border-red-500/35 px-3.5 py-2">
        <View className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
        <Text className="font-mono text-xs font-semibold text-red-400 w-10 shrink-0">
          {formatElapsed(state.durationMillis || 0)}
        </Text>
        <View className="flex-1 flex-row items-center gap-0.5 h-7 overflow-hidden">
          {levels.map((lvl, idx) => (
            <View
              key={idx}
              style={{ height: `${Math.round(lvl * 100)}%` }}
              className="flex-1 rounded-full bg-red-400/90"
            />
          ))}
        </View>
        <Pressable
          onPress={() => void handleCancel()}
          hitSlop={8}
          className="w-9 h-9 rounded-full items-center justify-center bg-white/10 active:opacity-75 shrink-0"
          accessibilityLabel="Cancel voice note"
        >
          <Trash2 size={16} color="#f87171" />
        </Pressable>
        <Pressable
          onPress={() => void handleSend()}
          hitSlop={8}
          className="w-9 h-9 rounded-full items-center justify-center bg-red-500 active:opacity-85 shrink-0"
          accessibilityLabel="Send voice note"
        >
          <Send size={15} color="#ffffff" />
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable
      disabled={disabled}
      onPress={() => void handleStart()}
      hitSlop={6}
      className={`p-1.5 rounded-full active:opacity-75 ${disabled ? 'opacity-40' : ''}`}
      accessibilityLabel="Record voice note"
    >
      <Mic size={18} color={palette.onSurfaceVariant} />
    </Pressable>
  );
}
