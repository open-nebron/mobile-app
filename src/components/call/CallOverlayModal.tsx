import * as React from 'react';
import {
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useParticipants,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import {
  ChevronDown,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Radio,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { formatCallDuration } from '@/lib/voice-api';
import { useCallStore } from '@/stores/call-store';

async function ensureMediaPermissions(needCamera: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const perms: Array<(typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]> =
    [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (needCamera) {
    perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  }
  const results = await PermissionsAndroid.requestMultiple(perms);
  const micOk =
    results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
    PermissionsAndroid.RESULTS.GRANTED;
  return micOk;
}

function useElapsedSeconds(startedAt?: string | null, active = false): number {
  const [elapsed, setElapsed] = React.useState(0);
  React.useEffect(() => {
    if (!active) {
      setElapsed(0);
      return;
    }
    const base = startedAt ? new Date(startedAt).getTime() : Date.now();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt, active]);
  return elapsed;
}

function ParticipantTile({
  identity,
  fallbackName,
  isLocal,
  isSpeaking,
  isMicEnabled,
}: {
  identity: string;
  fallbackName?: string;
  isLocal: boolean;
  isSpeaking: boolean;
  isMicEnabled: boolean;
}) {
  const userQuery = useQuery({
    queryKey: ['user', identity],
    queryFn: () => profileApi.getUserById(identity),
    enabled: Boolean(identity) && !isLocal,
    staleTime: 120_000,
  });

  const display = isLocal
    ? 'You'
    : userQuery.data?.name || userQuery.data?.username || fallbackName || 'Participant';

  return (
    <View className="items-center w-28 gap-2">
      <View
        className={`p-1 rounded-full border-2 ${
          isSpeaking ? 'border-emerald-400' : 'border-zinc-800'
        }`}
      >
        <Avatar uri={userQuery.data?.avatarUrl} name={display} size="lg" />
      </View>
      <Text className="text-xs font-semibold text-zinc-100 text-center" numberOfLines={1}>
        {display}
      </Text>
      <Text className="text-[10px] text-zinc-500">
        {!isMicEnabled ? 'Muted' : isSpeaking ? 'Speaking' : 'Connected'}
      </Text>
    </View>
  );
}

function LiveRoomStage({
  title,
  subtitle,
  isVideoPreferred,
  canPublish,
  minimized,
  onMinimize,
  onLeave,
}: {
  title: string;
  subtitle: string;
  isVideoPreferred: boolean;
  canPublish: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onLeave: () => void;
}) {
  const { showToast } = useToast();
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  const [muted, setMuted] = React.useState(!canPublish);
  const [camEnabled, setCamEnabled] = React.useState(isVideoPreferred && canPublish);
  const [speakerOn, setSpeakerOn] = React.useState(isVideoPreferred);
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('user');

  const elapsed = useElapsedSeconds(undefined, true);

  React.useEffect(() => {
    void AudioSession.selectAudioOutput(speakerOn ? 'speaker' : 'earpiece').catch(() => undefined);
  }, [speakerOn]);

  const toggleMic = async () => {
    if (!canPublish) {
      showToast('Muted', 'You do not have speak permission in this channel.', 'error');
      return;
    }
    const next = !muted;
    setMuted(next);
    await localParticipant.setMicrophoneEnabled(!next).catch(() => undefined);
  };

  const toggleCam = async () => {
    if (!canPublish) return;
    const next = !camEnabled;
    if (next) {
      await ensureMediaPermissions(true);
      const st = useCallStore.getState().callState;
      if (st.kind === 'active' && st.mode === 'audio') {
        try {
          await useCallStore.getState().upgradeCallToVideo();
          setCamEnabled(true);
          return;
        } catch (err) {
          showToast(
            'Camera Unavailable',
            err instanceof Error ? err.message : 'Could not switch call to video.',
            'error'
          );
          return;
        }
      }
    }
    setCamEnabled(next);
    await localParticipant.setCameraEnabled(next).catch(() => {
      setCamEnabled(false);
    });
  };

  const flipCamera = async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    const pub = localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub?.track as { restartTrack?: (opts: { facingMode: string }) => Promise<void> } | undefined;
    if (track?.restartTrack) {
      await track.restartTrack({ facingMode: next }).catch(() => undefined);
    }
  };

  const activeTracks = tracks.filter(isTrackReference);
  const remoteTracks = activeTracks.filter((t) => !t.participant.isLocal);
  const localTrack = activeTracks.find(
    (t) => t.participant.isLocal && t.source === Track.Source.Camera
  );

  if (minimized) {
    return null;
  }

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="bg-zinc-950">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-900">
        <Pressable
          onPress={onMinimize}
          className="w-9 h-9 rounded-full bg-zinc-900 items-center justify-center"
        >
          <ChevronDown size={20} color="#e4e4e7" />
        </Pressable>
        <View className="items-center flex-1 mx-3">
          <Text className="text-sm font-bold text-zinc-100" numberOfLines={1}>
            {title}
          </Text>
          <Text className="text-xs text-emerald-400 font-medium">
            {subtitle} · {formatCallDuration(elapsed)}
          </Text>
        </View>
        <View className="px-2.5 py-1 rounded-full bg-zinc-900">
          <Text className="text-[11px] font-semibold text-zinc-300">
            {participants.length} {participants.length === 1 ? 'user' : 'users'}
          </Text>
        </View>
      </View>

      {/* Main Stage */}
      <View className="flex-1 bg-zinc-950">
        {remoteTracks.length > 0 ? (
          <View className="flex-1 p-3 gap-3">
            {remoteTracks.map((tr) => (
              <View
                key={`${tr.participant.identity}-${tr.source}`}
                className="flex-1 rounded-2xl overflow-hidden bg-zinc-900"
              >
                <VideoTrack trackRef={tr} style={{ flex: 1 }} objectFit="cover" />
                <View className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/60">
                  <Text className="text-xs font-medium text-white">
                    {tr.participant.name || tr.participant.identity}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              alignItems: 'center',
              padding: 24,
            }}
          >
            <View className="flex-row flex-wrap justify-center gap-5">
              {participants.map((p) => (
                <ParticipantTile
                  key={p.sid}
                  identity={p.identity}
                  fallbackName={p.name}
                  isLocal={p.isLocal}
                  isSpeaking={p.isSpeaking}
                  isMicEnabled={p.isMicrophoneEnabled}
                />
              ))}
            </View>
          </ScrollView>
        )}

        {/* Local Video PiP */}
        {localTrack && camEnabled ? (
          <View className="absolute top-4 right-4 w-28 h-40 rounded-2xl overflow-hidden border border-zinc-700 bg-zinc-900">
            <VideoTrack
              trackRef={localTrack}
              style={{ flex: 1 }}
              objectFit="cover"
              mirror={facingMode === 'user'}
              zOrder={1}
            />
          </View>
        ) : null}
      </View>

      {/* Bottom Controls */}
      <View className="px-6 py-5 bg-zinc-950 border-t border-zinc-900">
        <View className="flex-row items-center justify-around">
          <Pressable
            onPress={() => void toggleMic()}
            className={`w-12 h-12 rounded-full items-center justify-center p-3.5 ${
              muted ? 'bg-zinc-100' : 'bg-zinc-900'
            }`}
          >
            {muted ? <MicOff size={22} color="#09090b" /> : <Mic size={22} color="#fafafa" />}
          </Pressable>

          <Pressable
            onPress={() => setSpeakerOn((v) => !v)}
            className={`w-12 h-12 rounded-full items-center justify-center p-3.5 ${
              speakerOn ? 'bg-zinc-100' : 'bg-zinc-900'
            }`}
          >
            {speakerOn ? (
              <Volume2 size={22} color="#09090b" />
            ) : (
              <VolumeX size={22} color="#fafafa" />
            )}
          </Pressable>

          <Pressable
            onPress={() => void toggleCam()}
            className={`w-12 h-12 rounded-full items-center justify-center p-3.5 ${
              camEnabled ? 'bg-zinc-100' : 'bg-zinc-900'
            }`}
          >
            {camEnabled ? (
              <Video size={22} color="#09090b" />
            ) : (
              <VideoOff size={22} color="#fafafa" />
            )}
          </Pressable>

          {camEnabled ? (
            <Pressable
              onPress={() => void flipCamera()}
              className="w-12 h-12 rounded-full items-center justify-center p-3.5 bg-zinc-900"
            >
              <SwitchCamera size={22} color="#fafafa" />
            </Pressable>
          ) : null}

          <Pressable
            onPress={onLeave}
            className="w-14 h-14 rounded-full items-center justify-center bg-red-600"
          >
            <PhoneOff size={22} color="#ffffff" />
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}

export function CallOverlayModal() {
  const { showToast } = useToast();
  const callState = useCallStore((s) => s.callState);
  const activeVoice = useCallStore((s) => s.activeVoice);
  const minimized = useCallStore((s) => s.minimized);
  const setMinimized = useCallStore((s) => s.setMinimized);
  const acceptIncomingCall = useCallStore((s) => s.acceptIncomingCall);
  const rejectIncomingCall = useCallStore((s) => s.rejectIncomingCall);
  const hangUpCall = useCallStore((s) => s.hangUpCall);
  const leaveSpaceVoice = useCallStore((s) => s.leaveSpaceVoice);

  const peerId =
    callState.kind === 'incoming'
      ? callState.callerId
      : callState.kind === 'outgoing'
        ? callState.calleeId
        : callState.kind === 'active'
          ? callState.peerId
          : undefined;

  const peerQuery = useQuery({
    queryKey: ['user', peerId],
    queryFn: () => profileApi.getUserById(peerId!),
    enabled: Boolean(peerId),
    staleTime: 120_000,
  });

  const peerName = peerQuery.data?.name || peerQuery.data?.username || 'Nebron User';
  const outgoingElapsed = useElapsedSeconds(
    callState.kind === 'outgoing' ? callState.startedAt : undefined,
    callState.kind === 'outgoing'
  );

  const isLiveSession = callState.kind === 'active' || Boolean(activeVoice);
  const liveUrl = callState.kind === 'active' ? callState.livekitUrl : activeVoice?.livekitUrl;
  const liveToken = callState.kind === 'active' ? callState.token : activeVoice?.token;
  const liveVideo =
    callState.kind === 'active'
      ? callState.mode === 'video'
      : Boolean(activeVoice?.initialVideo);
  const canPublish = callState.kind === 'active' ? true : Boolean(activeVoice?.canPublish);

  React.useEffect(() => {
    if (!isLiveSession) return;
    let active = true;
    void (async () => {
      await ensureMediaPermissions(liveVideo);
      if (active) {
        await AudioSession.startAudioSession().catch(() => undefined);
      }
    })();
    return () => {
      active = false;
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, [isLiveSession, liveVideo]);

  const showFullModal =
    callState.kind === 'incoming' ||
    callState.kind === 'outgoing' ||
    (isLiveSession && !minimized);

  return (
    <>
      {/* Keep LiveKitRoom mounted even when minimized so audio/VC stays alive */}
      {isLiveSession && liveUrl && liveToken ? (
        <Modal
          visible={showFullModal}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setMinimized(true)}
        >
          <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
            <LiveKitRoom
              key={liveToken}
              serverUrl={liveUrl}
              token={liveToken}
              connect={true}
              audio={canPublish}
              video={liveVideo && canPublish}
              onDisconnected={() => {
                const st = useCallStore.getState();
                if (st.callState.kind === 'active') {
                  if (st.callState.token === liveToken) {
                    void hangUpCall();
                  }
                } else if (st.activeVoice && st.activeVoice.token === liveToken) {
                  void leaveSpaceVoice();
                }
              }}
              onError={(err) => {
                showToast('Connection Issue', err.message || 'Voice connection error.', 'error');
              }}
            >
              <LiveRoomStage
                title={
                  callState.kind === 'active'
                    ? callState.isGroup
                      ? 'Group Call'
                      : peerName
                    : `#${activeVoice?.channelName || 'Voice'}`
                }
                subtitle={
                  callState.kind === 'active'
                    ? callState.mode === 'video'
                      ? 'Video Call'
                      : 'Voice Call'
                    : activeVoice?.spaceName || 'Space Voice'
                }
                isVideoPreferred={liveVideo}
                canPublish={canPublish}
                minimized={minimized}
                onMinimize={() => setMinimized(true)}
                onLeave={() => {
                  if (callState.kind === 'active') {
                    void hangUpCall();
                  } else {
                    void leaveSpaceVoice();
                  }
                }}
              />
            </LiveKitRoom>
          </SafeAreaProvider>
        </Modal>
      ) : null}

      {/* Incoming / Outgoing Ringing Overlay */}
      <Modal
        visible={callState.kind === 'incoming' || callState.kind === 'outgoing'}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (callState.kind === 'incoming') void rejectIncomingCall();
          else void hangUpCall();
        }}
      >
        <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
          <Screen edges={['top', 'bottom', 'left', 'right']} className="bg-zinc-950 justify-between py-12 px-6">
            <View className="items-center mt-12 gap-4">
              <Avatar uri={peerQuery.data?.avatarUrl} name={peerName} size="xl" />
              <Text className="text-2xl font-bold text-zinc-100">{peerName}</Text>
              <Text className="text-sm text-zinc-400">
                {callState.kind === 'incoming'
                  ? callState.mode === 'video'
                    ? 'Incoming video call...'
                    : 'Incoming voice call...'
                  : `Ringing... ${formatCallDuration(outgoingElapsed)}`}
              </Text>
            </View>

            {callState.kind === 'incoming' ? (
              <View className="flex-row items-center justify-around mb-8">
                <Pressable
                  onPress={() => void rejectIncomingCall()}
                  className="items-center gap-2"
                >
                  <View className="w-16 h-16 rounded-full bg-red-600 items-center justify-center">
                    <PhoneOff size={26} color="#ffffff" />
                  </View>
                  <Text className="text-xs font-medium text-zinc-400">Decline</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void ensureMediaPermissions(callState.mode === 'video').then(() =>
                      acceptIncomingCall()
                    );
                  }}
                  className="items-center gap-2"
                >
                  <View className="w-16 h-16 rounded-full bg-emerald-600 items-center justify-center">
                    <Phone size={26} color="#ffffff" />
                  </View>
                  <Text className="text-xs font-medium text-zinc-400">Accept</Text>
                </Pressable>
              </View>
            ) : (
              <View className="items-center mb-8">
                <Pressable onPress={() => void hangUpCall()} className="items-center gap-2">
                  <View className="w-16 h-16 rounded-full bg-red-600 items-center justify-center">
                    <PhoneOff size={26} color="#ffffff" />
                  </View>
                  <Text className="text-xs font-medium text-zinc-400">Cancel</Text>
                </Pressable>
              </View>
            )}
          </Screen>
        </SafeAreaProvider>
      </Modal>

      {/* Minimized Floating Pill */}
      {isLiveSession && minimized ? (
        <View
          pointerEvents="box-none"
          className="absolute top-12 left-4 right-4 z-50 flex-row items-center justify-between rounded-2xl bg-zinc-900 border border-zinc-800 px-3.5 py-2.5"
        >
          <Pressable
            onPress={() => setMinimized(false)}
            className="flex-row items-center gap-2.5 flex-1 mr-2"
          >
            <View className="w-8 h-8 rounded-full bg-emerald-500/20 items-center justify-center">
              <Radio size={15} color="#10b981" />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-zinc-100" numberOfLines={1}>
                {callState.kind === 'active'
                  ? callState.isGroup
                    ? 'Group Call'
                    : peerName
                  : `#${activeVoice?.channelName}`}
              </Text>
              <Text className="text-[11px] text-emerald-400">Tap to return</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              if (callState.kind === 'active') void hangUpCall();
              else void leaveSpaceVoice();
            }}
            className="w-8 h-8 rounded-full bg-red-600 items-center justify-center"
          >
            <PhoneOff size={14} color="#ffffff" />
          </Pressable>
        </View>
      ) : null}
    </>
  );
}
