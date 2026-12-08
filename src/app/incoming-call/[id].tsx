import * as React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PhoneIncoming, PhoneOff, Video } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { profileApi } from '@/lib/profile-api';
import { resolveLivekitWsUrl } from '@/lib/server-config';
import { voiceApi, type CallMode } from '@/lib/voice-api';
import { useCallStore } from '@/stores/call-store';
import { useServerStore } from '@/stores/server-store';

export default function IncomingCallScreen() {
  const { id, callerId, callerName, roomName, mode } = useLocalSearchParams<{
    id: string;
    callerId?: string;
    callerName?: string;
    roomName?: string;
    mode?: CallMode;
  }>();
  const router = useRouter();
  const callState = useCallStore((s) => s.callState);
  const setCallState = useCallStore((s) => s.setCallState);
  const acceptIncomingCall = useCallStore((s) => s.acceptIncomingCall);
  const rejectIncomingCall = useCallStore((s) => s.rejectIncomingCall);

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resolvedCaller, setResolvedCaller] = React.useState<{
    name: string;
    avatarUrl?: string | null;
  }>({
    name: callerName || 'Incoming caller',
  });

  React.useEffect(() => {
    const targetCallerId =
      callerId || (callState.kind === 'incoming' ? callState.callerId : undefined);
    if (!targetCallerId) return;

    profileApi
      .getUserById(targetCallerId)
      .then((profile) => {
        setResolvedCaller({
          name: profile.name || `@${profile.username}`,
          avatarUrl: profile.avatarUrl,
        });
      })
      .catch(() => undefined);
  }, [callerId, callState]);

  const handleAccept = async () => {
    if (!id || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (callState.kind === 'incoming' && callState.callId === id) {
        await acceptIncomingCall();
      } else {
        const accepted = await voiceApi.acceptCall(id);
        const config = useServerStore.getState().config;
        setCallState({
          kind: 'active',
          callId: accepted.call.id,
          roomName: accepted.call.roomName || roomName || `call-${id}`,
          livekitUrl: resolveLivekitWsUrl(config, accepted.livekitUrl),
          token: accepted.calleeToken,
          peerId: callerId || accepted.call.callerId,
          mode: accepted.call.mode || mode || 'audio',
          isGroup: false,
          startedAt: accepted.call.startedAt,
        });
      }
      router.replace('/(tabs)');
    } catch (err: any) {
      setError(err?.message || 'This call is no longer active.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!id || busy) return;
    setBusy(true);
    try {
      if (callState.kind === 'incoming' && callState.callId === id) {
        await rejectIncomingCall();
      } else {
        await voiceApi.rejectCall(id, 'reject').catch(() => undefined);
      }
    } finally {
      setBusy(false);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-1 bg-zinc-950 px-6 py-10 justify-between items-center">
        <View className="items-center mt-8 gap-4">
          <View className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex-row items-center gap-1.5">
            {mode === 'video' ? (
              <Video size={14} color="#34d399" />
            ) : (
              <PhoneIncoming size={14} color="#34d399" />
            )}
            <Text className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              {mode === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call'}
            </Text>
          </View>

          <Avatar uri={resolvedCaller.avatarUrl} name={resolvedCaller.name} size="xl" />

          <Text className="text-2xl font-bold text-white text-center">
            {resolvedCaller.name}
          </Text>
          <Text className="text-sm text-zinc-400">Call ID: {id}</Text>
          {error ? <Text className="text-sm text-rose-400 text-center mt-2">{error}</Text> : null}
        </View>

        <View className="w-full flex-row items-center justify-center gap-8 mb-6">
          <Pressable
            onPress={handleDecline}
            disabled={busy}
            className="h-16 w-16 rounded-full bg-rose-600 items-center justify-center active:opacity-80"
          >
            <PhoneOff size={26} color="#ffffff" />
          </Pressable>

          <Button
            onPress={handleAccept}
            disabled={busy}
            className="h-16 px-8 rounded-full bg-emerald-600"
          >
            {busy ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <View className="flex-row items-center gap-2">
                <PhoneIncoming size={22} color="#ffffff" />
                <Text className="text-base font-bold text-white">Answer</Text>
              </View>
            )}
          </Button>
        </View>
      </View>
    </Screen>
  );
}
