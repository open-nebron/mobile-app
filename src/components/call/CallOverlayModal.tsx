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
  AudioLines,
  BadgeCheck,
  ChevronDown,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useProfile } from '@/hooks/useProfile';
import { profileApi } from '@/lib/profile-api';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import type { ShareTarget } from '@/lib/share-utils';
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
  badgeLabel,
}: {
  identity: string;
  fallbackName?: string;
  isLocal: boolean;
  isSpeaking: boolean;
  isMicEnabled: boolean;
  badgeLabel?: string;
}) {
  const { palette, shared } = useAppTheme();
  const { data: myProfile } = useProfile();
  const userQuery = useQuery({
    queryKey: ['user', identity],
    queryFn: () => profileApi.getUserById(identity),
    enabled: Boolean(identity) && !isLocal,
    staleTime: 120_000,
  });

  const avatarUri = isLocal ? myProfile?.avatarUrl : userQuery.data?.avatarUrl;
  const rawName = isLocal
    ? 'You'
    : userQuery.data?.username
      ? `@${userQuery.data.username}`
      : userQuery.data?.name || fallbackName || 'Member';
  const statusText = !isMicEnabled
    ? 'Muted'
    : isSpeaking
      ? 'Speaking'
      : isLocal
        ? 'Live'
        : badgeLabel || 'In Voice';

  return (
    <View
      style={
        isSpeaking
          ? { borderWidth: 2, borderColor: shared.storyUnviewed }
          : undefined
      }
      className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 items-center justify-center gap-2.5"
    >
      <View className="relative">
        <Avatar uri={avatarUri} name={rawName} size="lg" />
        <View
          style={
            isSpeaking && isMicEnabled
              ? { backgroundColor: shared.storyUnviewed }
              : undefined
          }
          className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full items-center justify-center ${
            isSpeaking && isMicEnabled
              ? ''
              : 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
          }`}
        >
          {!isMicEnabled ? (
            <MicOff size={12} color={palette.onSurface} />
          ) : (
            <Mic
              size={12}
              color={isSpeaking ? palette.surface : palette.onSurface}
            />
          )}
        </View>
      </View>
      <View className="items-center gap-0.5 w-full">
        <Text
          className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface text-center"
          numberOfLines={1}
        >
          {rawName}
        </Text>
        <Text
          style={{
            color: !isMicEnabled
              ? palette.onSurfaceVariant
              : isSpeaking || isLocal
                ? shared.storyUnviewed
                : palette.onSurfaceVariant,
          }}
          className="text-[11px] font-mono font-medium"
        >
          {statusText}
        </Text>
      </View>
    </View>
  );
}

function ListenerAvatar({
  identity,
  fallbackName,
  index,
}: {
  identity: string;
  fallbackName?: string;
  index: number;
}) {
  const userQuery = useQuery({
    queryKey: ['user', identity],
    queryFn: () => profileApi.getUserById(identity),
    enabled: Boolean(identity),
    staleTime: 120_000,
  });
  return (
    <View style={{ marginLeft: index === 0 ? 0 : -8 }}>
      <Avatar
        uri={userQuery.data?.avatarUrl}
        name={userQuery.data?.name || fallbackName || 'Listener'}
        size="xs"
      />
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
  isSpaceVoice,
  spaceId,
  isVideoPreferred,
  canPublish,
  minimized,
  onMinimize,
  onLeave,
}: {
  title: string;
  subtitle: string;
  isSpaceVoice: boolean;
  spaceId?: string;
  isVideoPreferred: boolean;
  canPublish: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onLeave: () => void;
}) {
  const { palette, shared } = useAppTheme();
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

  const [speakerOn, setSpeakerOn] = React.useState(isVideoPreferred || isSpaceVoice);
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('user');
  const [pendingMic, setPendingMic] = React.useState(false);
  const [handRaised, setHandRaised] = React.useState(false);
  const [invitePending, setInvitePending] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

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

  const handleToggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    try {
      void localParticipant.setMetadata?.(JSON.stringify({ handRaised: next }));
    } catch {
      // Metadata update is best-effort
    }
    showToast(next ? 'Hand raised' : 'Hand lowered', undefined, 'success');
  };

  const handleInvite = async () => {
    if (!spaceId || invitePending) return;
    setInvitePending(true);
    try {
      const invite = await spacesApi.createInvite(spaceId);
      setShareTarget({
        kind: 'space_invite',
        spaceId,
        spaceName: subtitle,
        code: invite.code,
        url: invite.url,
      });
    } catch (err) {
      showToast(
        'Invite Unavailable',
        err instanceof Error ? err.message : 'Could not create invite.',
        'error'
      );
    } finally {
      setInvitePending(false);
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

  // Split speakers (first 6 or those with mic/speaking) vs extra listeners for stage + listener strip
  const stageParticipants = participants.slice(0, 6);
  const listenerParticipants = participants.slice(6);

  if (minimized) {
    return null;
  }

  return (
    <Screen
      edges={['top', 'bottom', 'left', 'right']}
      className="bg-light-surface dark:bg-dark-surface justify-between"
    >
      {/* TOP HEADER */}
      <View className="flex-row items-center justify-between px-4 pt-2 pb-3 gap-2">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={onMinimize}
            className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
            accessibilityLabel="Minimize voice room"
          >
            <ChevronDown size={19} color={palette.onSurface} />
          </Pressable>
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1.5">
              <AudioLines size={16} color={shared.storyUnviewed} />
              <Text
                className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                numberOfLines={1}
              >
                {title.replace(/^#/, '')}
              </Text>
            </View>
            <Text
              className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
              numberOfLines={1}
            >
              {isSpaceVoice
                ? `${subtitle} · E2E Audio · ${formatCallDuration(elapsed)}`
                : `${subtitle} · ${formatCallDuration(elapsed)}`}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          {camEnabled ? (
            <Pressable
              onPress={() => void flipCamera()}
              className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
              accessibilityLabel="Flip camera"
            >
              <SwitchCamera size={17} color={palette.onSurface} />
            </Pressable>
          ) : null}
          {isSpaceVoice && spaceId ? (
            <Pressable
              onPress={() => void handleInvite()}
              disabled={invitePending}
              className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
              accessibilityLabel="Invite to voice"
            >
              <UserPlus size={17} color={palette.onSurface} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* MAIN STAGE: VIDEO OR 2-COLUMN GLASS SPEAKERS GRID + LISTENERS STRIP */}
      <View className="flex-1 px-4 pb-24">
        {remoteTracks.length > 0 ? (
          <View className="flex-1 gap-2.5">
            {remoteTracks.map((tr) => (
              <RemoteVideoTile key={`${tr.participant.identity}-${tr.source}`} trackRef={tr} />
            ))}
          </View>
        ) : localTrack && camEnabled ? (
          <View className="flex-1 rounded-lg overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low">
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
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: 16 }}
          >
            {/* Stage Section Header */}
            <View className="flex-row items-center justify-between px-0.5">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                On Stage · {stageParticipants.length}
              </Text>
              <Text
                style={{ color: shared.storyUnviewed }}
                className="text-xs font-mono font-medium"
              >
                48kHz Stereo
              </Text>
            </View>

            {/* 2-Column Glass Grid */}
            <View className="flex-row flex-wrap justify-between gap-y-2.5">
              {stageParticipants.map((p) => (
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

            {/* Listeners / Hand Raise Strip */}
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                {listenerParticipants.length > 0 ? (
                  <View className="flex-row items-center">
                    {listenerParticipants.slice(0, 3).map((lp, idx) => (
                      <ListenerAvatar
                        key={lp.sid}
                        identity={lp.identity}
                        fallbackName={lp.name}
                        index={idx}
                      />
                    ))}
                  </View>
                ) : null}
                <Text
                  className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                  numberOfLines={1}
                >
                  {listenerParticipants.length > 0
                    ? `${listenerParticipants.length} listening`
                    : `${participants.length} in room · Tap Hand to signal`}
                </Text>
              </View>

              <Pressable
                onPress={handleToggleHand}
                style={
                  handRaised
                    ? { backgroundColor: `${palette.secondary}26` }
                    : undefined
                }
                className={`px-3 py-1.5 rounded-full flex-row items-center gap-1.5 ${
                  handRaised
                    ? ''
                    : 'bg-light-surface-container dark:bg-dark-surface-container'
                }`}
              >
                <Hand
                  size={13}
                  color={handRaised ? palette.secondary : palette.onSurface}
                />
                <Text
                  style={handRaised ? { color: palette.secondary } : undefined}
                  className={`text-xs font-semibold ${
                    handRaised
                      ? ''
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {handRaised ? 'Raised' : 'Hand'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        )}

        {/* Local Video PiP when viewing remote video */}
        {remoteTracks.length > 0 && localTrack && camEnabled ? (
          <View className="absolute bottom-24 right-5 w-28 h-40 rounded-lg border border-white/25 bg-dark-surface-container overflow-hidden">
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

      {/* BOTTOM FLOATING GLASS AUDIO CONTROLS */}
      <View className="absolute bottom-5 left-4 right-4 bg-light-surface-container-high/95 dark:bg-dark-surface-container-high/95 rounded-full px-3 py-2 flex-row items-center justify-between border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xl">
        <Pressable
          onPress={() => void toggleMic()}
          className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary items-center justify-center active:opacity-80"
          accessibilityLabel={muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {muted ? (
            <MicOff size={19} color={palette.onPrimary} />
          ) : (
            <Mic size={19} color={palette.onPrimary} />
          )}
        </Pressable>

        <Pressable
          onPress={() => setSpeakerOn((v) => !v)}
          className={`w-11 h-11 rounded-full items-center justify-center active:opacity-80 ${
            speakerOn
              ? 'bg-light-surface-container dark:bg-dark-surface-container'
              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'
          }`}
          accessibilityLabel={speakerOn ? 'Switch to earpiece' : 'Switch to speaker'}
        >
          {speakerOn ? (
            <Volume2 size={19} color={palette.onSurface} />
          ) : (
            <VolumeX size={19} color={palette.onSurfaceVariant} />
          )}
        </Pressable>

        <Pressable
          onPress={() => void toggleCam()}
          className={`w-11 h-11 rounded-full items-center justify-center active:opacity-80 ${
            camEnabled
              ? 'bg-light-primary dark:bg-dark-primary'
              : 'bg-light-surface-container dark:bg-dark-surface-container'
          }`}
          accessibilityLabel="Toggle camera"
        >
          {camEnabled ? (
            <Video size={19} color={palette.onPrimary} />
          ) : (
            <VideoOff size={19} color={palette.onSurface} />
          )}
        </Pressable>

        <Pressable
          onPress={onMinimize}
          className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
          accessibilityLabel="Open room chat"
        >
          <MessageSquare size={19} color={palette.onSurface} />
        </Pressable>

        <Pressable
          onPress={onLeave}
          className="px-4 h-11 rounded-full bg-light-error-container dark:bg-dark-error-container flex-row items-center gap-1.5 active:opacity-80"
          accessibilityLabel="Leave voice room"
        >
          <PhoneOff size={16} color={palette.onErrorContainer} />
          <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
            Leave
          </Text>
        </Pressable>
      </View>

      <ShareSheetModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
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
  const { palette, shared } = useAppTheme();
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
                    : activeVoice?.channelName || 'Voice'
                }
                subtitle={
                  callState.kind === 'active'
                    ? callState.mode === 'video'
                      ? 'Video Call'
                      : 'Voice Call'
                    : activeVoice?.spaceName || 'Space Voice'
                }
                isSpaceVoice={callState.kind !== 'active' && Boolean(activeVoice)}
                spaceId={callState.kind !== 'active' ? activeVoice?.spaceId : undefined}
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
        <SafeAreaProvider style={{ flex: 1, backgroundColor: palette.surfaceDim }}>
          <Screen
            edges={['top', 'bottom', 'left', 'right']}
            className="bg-light-background dark:bg-dark-surface-dim justify-between py-12 px-6"
          >
            {/* Top Call Type Badge */}
            <View className="items-center gap-3 mt-2">
              <View className="px-3.5 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex-row items-center gap-2">
                {(callState.kind === 'incoming' || callState.kind === 'outgoing') &&
                callState.mode === 'video' ? (
                  <Video size={14} color={shared.storyUnviewed} />
                ) : (
                  <Phone size={14} color={shared.storyUnviewed} />
                )}
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {callState.kind === 'incoming'
                    ? callState.mode === 'video'
                      ? 'Incoming Video Call'
                      : 'Incoming Voice Call'
                    : callState.kind === 'outgoing' && callState.mode === 'video'
                      ? 'Outgoing Video Call'
                      : 'Outgoing Voice Call'}
                </Text>
              </View>
              <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {callState.kind === 'incoming'
                  ? 'Ringing · End-to-End Encrypted'
                  : `Ringing · ${formatCallDuration(outgoingElapsed)}`}
              </Text>
            </View>

            {/* Center Caller Identity */}
            <View className="items-center gap-4 my-auto">
              <View className="relative">
                <View
                  style={{ backgroundColor: `${shared.storyUnviewed}33` }}
                  className="rounded-full p-1.5"
                >
                  <Avatar uri={peerQuery.data?.avatarUrl} name={peerName} size="xl" />
                </View>
                <View
                  style={{ backgroundColor: shared.storyUnviewed }}
                  className="absolute bottom-1 right-1 w-7 h-7 rounded-full items-center justify-center border-2 border-light-background dark:border-dark-surface-dim"
                >
                  <AudioLines size={14} color={palette.onPrimary} />
                </View>
              </View>

              <View className="items-center gap-1">
                <View className="flex-row items-center gap-1.5">
                  <Text className="text-[26px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    {peerName}
                  </Text>
                  {peerQuery.data?.verified ? (
                    <BadgeCheck size={18} color={shared.infoBlue} />
                  ) : null}
                </View>
                {peerQuery.data?.username ? (
                  <Text className="font-mono text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    @{peerQuery.data.username}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Bottom Ringing Actions */}
            {callState.kind === 'incoming' ? (
              <View className="flex-row items-center justify-around mb-4">
                <Pressable
                  onPress={() => void rejectIncomingCall()}
                  className="items-center gap-2 active:opacity-80"
                >
                  <View className="w-16 h-16 rounded-full bg-light-error-container dark:bg-dark-error-container items-center justify-center">
                    <PhoneOff size={26} color={palette.onErrorContainer} />
                  </View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Decline
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void ensureMediaPermissions(callState.mode === 'video').then(() =>
                      acceptIncomingCall()
                    );
                  }}
                  className="items-center gap-2 active:opacity-85"
                >
                  <View
                    style={{ backgroundColor: shared.storyUnviewed }}
                    className="w-16 h-16 rounded-full items-center justify-center"
                  >
                    {callState.mode === 'video' ? (
                      <Video size={26} color={palette.onPrimary} />
                    ) : (
                      <Phone size={26} color={palette.onPrimary} />
                    )}
                  </View>
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Accept
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="items-center mb-4">
                <Pressable
                  onPress={() => void hangUpCall()}
                  className="items-center gap-2 active:opacity-80"
                >
                  <View className="w-16 h-16 rounded-full bg-light-error-container dark:bg-dark-error-container items-center justify-center">
                    <PhoneOff size={26} color={palette.onErrorContainer} />
                  </View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Cancel
                  </Text>
                </Pressable>
              </View>
            )}
          </Screen>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
