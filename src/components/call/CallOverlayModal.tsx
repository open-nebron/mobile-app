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
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  AndroidAudioTypePresets,
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useParticipants,
  useTracks,
  type TrackReference,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import {
  ChevronDown,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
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
  const { data: myProfile } = useProfile();
  const userQuery = useQuery({
    queryKey: ['user', identity],
    queryFn: () => profileApi.getUserById(identity),
    enabled: Boolean(identity) && !isLocal,
    staleTime: 120_000,
  });

  const avatarUri = isLocal ? myProfile?.avatarUrl : userQuery.data?.avatarUrl;
  const rawName = isLocal
    ? myProfile?.name || myProfile?.username || 'You'
    : userQuery.data?.name || userQuery.data?.username || fallbackName || 'Participant';
  const display = isLocal && rawName !== 'You' ? `${rawName} (You)` : rawName;

  return (
    <View
      className={`min-w-[148px] flex-1 basis-[44%] rounded-3xl bg-zinc-900 p-5 items-center justify-center gap-3 border ${
        isSpeaking ? 'border-emerald-500' : 'border-zinc-800/80'
      }`}
    >
      <View className="relative">
        <Avatar uri={avatarUri} name={rawName} size="lg" />
        {!isMicEnabled ? (
          <View className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-zinc-950 border border-zinc-700 items-center justify-center">
            <MicOff size={11} color="#f87171" />
          </View>
        ) : null}
      </View>
      <View className="items-center gap-0.5 w-full">
        <Text className="text-sm font-semibold text-zinc-100 text-center" numberOfLines={1}>
          {display}
        </Text>
        <Text
          className={`text-[11px] font-medium ${
            isSpeaking ? 'text-emerald-400' : 'text-zinc-500'
          }`}
        >
          {!isMicEnabled ? 'Muted' : isSpeaking ? 'Speaking' : 'In Voice'}
        </Text>
      </View>
    </View>
  );
}

function RemoteVideoTile({ trackRef }: { trackRef: TrackReference }) {
  const userQuery = useQuery({
    queryKey: ['user', trackRef.participant.identity],
    queryFn: () => profileApi.getUserById(trackRef.participant.identity),
    enabled: Boolean(trackRef.participant.identity),
    staleTime: 120_000,
  });
  const label =
    userQuery.data?.name ||
    userQuery.data?.username ||
    trackRef.participant.name ||
    'Participant';

  return (
    <View className="flex-1 rounded-3xl overflow-hidden bg-zinc-900">
      <VideoTrack trackRef={trackRef} style={{ flex: 1 }} objectFit="cover" />
      <View className="absolute bottom-3 left-3 flex-row items-center gap-1.5 px-3 py-1 rounded-full bg-black/65">
        <Text className="text-xs font-semibold text-white">{label}</Text>
        {!trackRef.participant.isMicrophoneEnabled ? (
          <MicOff size={11} color="#f87171" />
        ) : null}
      </View>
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
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
  } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  const [speakerOn, setSpeakerOn] = React.useState(isVideoPreferred);
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('user');
  const [pendingMic, setPendingMic] = React.useState(false);

  const elapsed = useElapsedSeconds(undefined, true);
  const muted = !isMicrophoneEnabled;
  const camEnabled = isCameraEnabled;

  React.useEffect(() => {
    void AudioSession.selectAudioOutput(speakerOn ? 'speaker' : 'earpiece').catch(() => undefined);
  }, [speakerOn]);

  const toggleMic = async () => {
    if (pendingMic) return;
    if (!canPublish) {
      showToast('Muted', 'You do not have speak permission in this channel.', 'error');
      return;
    }
    setPendingMic(true);
    try {
      await ensureMediaPermissions(false);
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {
      showToast('Microphone Error', 'Could not toggle microphone.', 'error');
    } finally {
      setPendingMic(false);
    }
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
    await localParticipant.setCameraEnabled(next).catch(() => undefined);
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

  const activeTracks = tracks.filter(
    (t): t is TrackReference =>
      isTrackReference(t) &&
      Boolean(t.publication?.track) &&
      !t.publication?.isMuted &&
      t.publication?.isEnabled !== false &&
      (t.source !== Track.Source.Camera || t.participant.isCameraEnabled)
  );
  const remoteTracks = activeTracks.filter((t) => !t.participant.isLocal);
  const localTrack = activeTracks.find(
    (t) => t.participant.isLocal && t.source === Track.Source.Camera
  );

  if (minimized) {
    return null;
  }

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="bg-zinc-950">
      {/* Sleek Floating Top Bar */}
      <View className="flex-row items-center justify-between px-4 pt-2 pb-3">
        <Pressable
          onPress={onMinimize}
          className="w-10 h-10 rounded-full bg-zinc-900/90 items-center justify-center"
        >
          <ChevronDown size={20} color="#e4e4e7" />
        </Pressable>

        <View className="items-center flex-1 mx-3">
          <Text className="text-base font-bold text-zinc-100" numberOfLines={1}>
            {title}
          </Text>
          <View className="flex-row items-center gap-1.5 mt-0.5">
            <View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <Text className="text-xs font-medium text-zinc-400">
              {subtitle} · {formatCallDuration(elapsed)}
            </Text>
          </View>
        </View>

        {camEnabled ? (
          <Pressable
            onPress={() => void flipCamera()}
            className="w-10 h-10 rounded-full bg-zinc-900/90 items-center justify-center"
          >
            <SwitchCamera size={18} color="#e4e4e7" />
          </Pressable>
        ) : (
          <View className="w-10 h-10" />
        )}
      </View>

      {/* Main Stage */}
      <View className="flex-1 px-3 pb-2">
        {remoteTracks.length > 0 ? (
          <View className="flex-1 gap-2.5">
            {remoteTracks.map((tr) => (
              <RemoteVideoTile key={`${tr.participant.identity}-${tr.source}`} trackRef={tr} />
            ))}
          </View>
        ) : localTrack && camEnabled ? (
          <View className="flex-1 rounded-3xl overflow-hidden bg-zinc-900">
            <VideoTrack
              trackRef={localTrack}
              style={{ flex: 1 }}
              objectFit="cover"
              mirror={facingMode === 'user'}
              zOrder={0}
            />
            <View className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/65">
              <Text className="text-xs font-semibold text-white">Your Camera</Text>
            </View>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
              padding: 12,
            }}
          >
            <View className="flex-row flex-wrap gap-3">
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

        {/* Local Video PiP when viewing remote video */}
        {remoteTracks.length > 0 && localTrack && camEnabled ? (
          <View className="absolute bottom-4 right-5 w-28 h-40 rounded-2xl border border-white/25 bg-zinc-900">
            <VideoTrack
              trackRef={localTrack}
              style={{ flex: 1, borderRadius: 16 }}
              objectFit="cover"
              mirror={facingMode === 'user'}
              zOrder={1}
            />
          </View>
        ) : null}
      </View>

      {/* Bottom Control Dock with Labels */}
      <View className="mx-4 mb-4 mt-2 rounded-3xl bg-zinc-900 px-5 py-3.5 flex-row items-center justify-around">
        <Pressable
          onPress={() => void toggleMic()}
          className="items-center gap-1.5"
        >
          <View
            className={`w-12 h-12 rounded-full items-center justify-center ${
              muted ? 'bg-zinc-100' : 'bg-zinc-800'
            }`}
          >
            {muted ? <MicOff size={20} color="#09090b" /> : <Mic size={20} color="#fafafa" />}
          </View>
          <Text className="text-[11px] font-medium text-zinc-400">
            {muted ? 'Unmute' : 'Mute'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setSpeakerOn((v) => !v)}
          className="items-center gap-1.5"
        >
          <View
            className={`w-12 h-12 rounded-full items-center justify-center ${
              speakerOn ? 'bg-zinc-100' : 'bg-zinc-800'
            }`}
          >
            {speakerOn ? (
              <Volume2 size={20} color="#09090b" />
            ) : (
              <VolumeX size={20} color="#fafafa" />
            )}
          </View>
          <Text className="text-[11px] font-medium text-zinc-400">
            {speakerOn ? 'Speaker' : 'Phone'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void toggleCam()}
          className="items-center gap-1.5"
        >
          <View
            className={`w-12 h-12 rounded-full items-center justify-center ${
              camEnabled ? 'bg-zinc-100' : 'bg-zinc-800'
            }`}
          >
            {camEnabled ? (
              <Video size={20} color="#09090b" />
            ) : (
              <VideoOff size={20} color="#fafafa" />
            )}
          </View>
          <Text className="text-[11px] font-medium text-zinc-400">Camera</Text>
        </Pressable>

        <Pressable
          onPress={onLeave}
          className="items-center gap-1.5"
        >
          <View className="w-12 h-12 rounded-full items-center justify-center bg-red-600">
            <PhoneOff size={20} color="#ffffff" />
          </View>
          <Text className="text-[11px] font-medium text-red-400">End</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

export function ActiveCallBanner() {
  const insets = useSafeAreaInsets();
  const callState = useCallStore((s) => s.callState);
  const activeVoice = useCallStore((s) => s.activeVoice);
  const minimized = useCallStore((s) => s.minimized);
  const setMinimized = useCallStore((s) => s.setMinimized);
  const hangUpCall = useCallStore((s) => s.hangUpCall);
  const leaveSpaceVoice = useCallStore((s) => s.leaveSpaceVoice);

  const isLiveSession = callState.kind === 'active' || Boolean(activeVoice);
  const visible = isLiveSession && minimized;
  const elapsed = useElapsedSeconds(
    callState.kind === 'active' ? callState.startedAt : activeVoice?.startedAt,
    visible
  );

  const peerId = callState.kind === 'active' ? callState.peerId : undefined;
  const peerQuery = useQuery({
    queryKey: ['user', peerId],
    queryFn: () => profileApi.getUserById(peerId!),
    enabled: Boolean(peerId) && visible,
    staleTime: 120_000,
  });

  if (!visible) return null;

  const title =
    callState.kind === 'active'
      ? callState.isGroup
        ? 'Group Call'
        : peerQuery.data?.name || peerQuery.data?.username || 'Active Call'
      : `#${activeVoice?.channelName || 'Voice'}`;

  return (
    <View
      style={{
        paddingTop: Math.max(insets.top, 24) + 4,
        backgroundColor: '#059669',
      }}
      className="px-4 pb-2.5 flex-row items-center justify-between"
    >
      <Pressable
        onPress={() => setMinimized(false)}
        className="flex-row items-center gap-2 flex-1 mr-3"
      >
        <View className="w-2 h-2 rounded-full bg-white" />
        <Text className="text-xs font-bold text-white" numberOfLines={1}>
          Tap to return · {title}
        </Text>
        <Text className="text-xs font-semibold text-emerald-100">
          {formatCallDuration(elapsed)}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => {
          if (callState.kind === 'active') void hangUpCall();
          else void leaveSpaceVoice();
        }}
        className="rounded-full bg-black/25 px-3 py-1"
      >
        <Text className="text-[11px] font-bold text-white">End</Text>
      </Pressable>
    </View>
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
        await AudioSession.configureAudio({
          android: {
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
        }).catch(() => undefined);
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
    </>
  );
}
