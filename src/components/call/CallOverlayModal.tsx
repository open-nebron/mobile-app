import * as React from 'react';
import {
  Alert,
  AppState,
  Modal,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { soundEffects } from '@/lib/sound-effects';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AndroidAudioTypePresets,
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
  type TrackReference,
} from '@livekit/react-native';
import {
  ConnectionQuality,
  ConnectionState,
  DisconnectReason,
  RoomEvent,
  Track,
} from 'livekit-client';
import * as Clipboard from 'expo-clipboard';
import {
  AudioLines,
  BadgeCheck,
  ChevronDown,
  Copy,
  Eye,
  Hand,
  HeadphoneOff,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Phone,
  PhoneOff,
  PinOff,
  SwitchCamera,
  User,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { ActionSheetModal } from '@/components/ui/CustomSheet';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useProfile } from '@/hooks/useProfile';
import { chatApi } from '@/lib/chat-api';
import { profileApi } from '@/lib/profile-api';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import type { ShareTarget } from '@/lib/share-utils';
import { formatCallDuration } from '@/lib/voice-api';
import { useCallStore } from '@/stores/call-store';

const VoiceKeepAliveNative = NativeModules.VoiceKeepAlive as
  | { start?: (title: string, body: string) => void; stop?: () => void }
  | undefined;

const TRANSIENT_RECONNECT_DELAYS_MS = [0, 2000, 4000, 7000, 10_000] as const;

const LIVEKIT_ROOM_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: false,
} as const;

const LIVEKIT_CONNECT_OPTIONS = {
  autoSubscribe: true,
  maxRetries: 5,
  peerConnectionTimeout: 20_000,
  websocketTimeout: 20_000,
} as const;

async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch {
    // Non-fatal; foreground notification may still appear or fail silently on OEMs
  }
}

async function ensureMediaPermissions(
  needCamera: boolean
): Promise<{ micOk: boolean; cameraOk: boolean }> {
  if (Platform.OS !== 'android') return { micOk: true, cameraOk: true };
  const perms: Array<(typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]> =
    [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (needCamera) {
    perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  }
  const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version) || 0;
  if (apiLevel >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
    perms.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  }
  const results = await PermissionsAndroid.requestMultiple(perms);
  const micOk =
    results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
    PermissionsAndroid.RESULTS.GRANTED;
  const cameraOk = !needCamera
    ? true
    : results[PermissionsAndroid.PERMISSIONS.CAMERA] ===
      PermissionsAndroid.RESULTS.GRANTED;
  return { micOk, cameraOk };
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

function hasHandRaised(metadata?: string | null): boolean {
  if (!metadata) return false;
  try {
    return Boolean((JSON.parse(metadata) as { handRaised?: unknown }).handRaised);
  } catch {
    return false;
  }
}

function ParticipantTile({
  identity,
  fallbackName,
  isLocal,
  isSpeaking,
  isMicEnabled,
  isDeafened,
  isScreenSharing,
  handRaised,
  cameraTrack,
  facingMode = 'user',
  badgeLabel,
  onPressVideo,
}: {
  identity: string;
  fallbackName?: string;
  isLocal: boolean;
  isSpeaking: boolean;
  isMicEnabled: boolean;
  isDeafened?: boolean;
  isScreenSharing?: boolean;
  handRaised?: boolean;
  cameraTrack?: TrackReference;
  facingMode?: 'user' | 'environment';
  badgeLabel?: string;
  onPressVideo?: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const room = useRoomContext();
  const { showToast } = useToast();
  const { data: myProfile } = useProfile();
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [locallyMuted, setLocallyMuted] = React.useState(false);
  const userQuery = useQuery({
    queryKey: ['user', identity],
    queryFn: () => profileApi.getUserById(identity),
    enabled: Boolean(identity) && !isLocal,
    staleTime: 120_000,
  });

  const avatarUri = isLocal ? myProfile?.avatarUrl : userQuery.data?.avatarUrl;
  const rawName = isLocal
    ? 'You'
    : userQuery.data?.name ||
      (userQuery.data?.username ? `@${userQuery.data.username}` : fallbackName || 'Member');
  const statusText = isDeafened
    ? 'Deafened'
    : locallyMuted
      ? 'Muted for you'
      : !isMicEnabled
        ? 'Muted'
        : isSpeaking
          ? 'Speaking'
          : isLocal
            ? 'Live'
            : badgeLabel || 'In Voice';

  const openParticipantMenu = React.useCallback(() => {
    if (isLocal || !identity) return;
    setOptionsOpen(true);
  }, [isLocal, identity]);

  const handleToggleLocalMute = React.useCallback(() => {
    if (!room || !identity) return;
    const remote = room.remoteParticipants.get(identity);
    const nextMuted = !locallyMuted;
    if (remote) {
      remote.audioTrackPublications.forEach((pub) => {
        try {
          pub.setSubscribed(!nextMuted);
        } catch {
          // Ignore LiveKit subscription edge errors
        }
      });
    }
    setLocallyMuted(nextMuted);
    showToast(
      nextMuted ? 'Muted for you' : 'Unmuted for you',
      nextMuted ? `${rawName} is now silenced locally.` : `You can hear ${rawName} again.`
    );
  }, [room, identity, locallyMuted, rawName, showToast]);

  const handleSendMessage = React.useCallback(async () => {
    if (!identity) return;
    try {
      const dm = await chatApi.createDirect(identity);
      if (dm.conversationId) {
        useCallStore.getState().setMinimized(true);
        router.push(`/chat/${dm.conversationId}` as never);
      }
    } catch {
      showToast('Error', 'Could not open direct message.', 'error');
    }
  }, [identity, router, showToast]);

  const participantSheet = !isLocal && identity ? (
    <ActionSheetModal
      visible={optionsOpen}
      title={`${rawName}${userQuery.data?.username ? ` · @${userQuery.data.username}` : ''} (${statusText})`}
      actions={[
        {
          label: 'View Profile',
          icon: <User size={16} color="#a78bfa" />,
          onPress: () => {
            useCallStore.getState().setMinimized(true);
            router.push(`/users/${identity}` as never);
          },
        },
        {
          label: 'Send Message',
          icon: <MessageSquare size={16} color="#60a5fa" />,
          onPress: () => void handleSendMessage(),
        },
        {
          label: locallyMuted ? 'Unmute for Me' : 'Mute for Me',
          icon: locallyMuted ? (
            <Volume2 size={16} color="#34d399" />
          ) : (
            <VolumeX size={16} color="#f59e0b" />
          ),
          onPress: handleToggleLocalMute,
        },
        ...(userQuery.data?.username
          ? [
              {
                label: `Copy @${userQuery.data.username}`,
                icon: <Copy size={16} color="#a1a1aa" />,
                onPress: () => {
                  void Clipboard.setStringAsync(`@${userQuery.data!.username}`);
                  showToast('Copied', `@${userQuery.data!.username} copied.`, 'success');
                },
              },
            ]
          : []),
        {
          label: 'Copy User ID',
          icon: <Copy size={16} color="#71717a" />,
          onPress: () => {
            void Clipboard.setStringAsync(identity);
            showToast('Copied', 'User ID copied to clipboard.', 'success');
          },
        },
      ]}
      onClose={() => setOptionsOpen(false)}
    />
  ) : null;

  if (cameraTrack) {
    return (
      <>
      <Pressable
        onPress={onPressVideo}
        onLongPress={openParticipantMenu}
        delayLongPress={260}
        style={[
          { height: 230 },
          isSpeaking
            ? { borderWidth: 2, borderColor: shared.storyUnviewed }
            : undefined,
        ]}
        className="w-[48.5%] rounded-xl overflow-hidden bg-zinc-900 relative"
      >
        <VideoTrack
          trackRef={cameraTrack}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          mirror={isLocal && facingMode === 'user'}
          zOrder={0}
        />
        {handRaised || isScreenSharing ? (
          <View className="absolute top-2 right-2 flex-row items-center gap-1">
            {isScreenSharing ? (
              <View className="h-6 px-2 rounded-full bg-emerald-600/90 flex-row items-center gap-1">
                <Monitor size={11} color="#ffffff" />
                <Text className="text-[10px] font-semibold text-white">Live</Text>
              </View>
            ) : null}
            {handRaised ? (
              <View className="w-6 h-6 rounded-full bg-amber-500/90 items-center justify-center">
                <Hand size={12} color="#ffffff" />
              </View>
            ) : null}
          </View>
        ) : null}
        <View className="absolute bottom-2 left-2 right-2 flex-row items-center justify-between gap-1.5 rounded-lg bg-black/70 px-2.5 py-1.5">
          <Text className="text-[11px] font-semibold text-white flex-1" numberOfLines={1}>
            {rawName}
          </Text>
          <View className="flex-row items-center gap-1">
            {isDeafened ? <HeadphoneOff size={11} color="#f87171" /> : null}
            {!isMicEnabled ? (
              <MicOff size={11} color="#f87171" />
            ) : (
              <Mic size={11} color={isSpeaking ? shared.storyUnviewed : '#e4e4e7'} />
            )}
          </View>
        </View>
      </Pressable>
      {participantSheet}
      </>
    );
  }

  return (
    <>
    <Pressable
      onLongPress={openParticipantMenu}
      delayLongPress={260}
      style={
        isSpeaking
          ? { borderWidth: 2, borderColor: shared.storyUnviewed }
          : undefined
      }
      className="w-[48.5%] rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 items-center justify-center gap-2.5 relative"
    >
      {handRaised || isScreenSharing ? (
        <View className="absolute top-2 right-2 flex-row items-center gap-1">
          {isScreenSharing ? (
            <View className="h-5 px-1.5 rounded-full bg-emerald-500/20 flex-row items-center gap-1">
              <Monitor size={10} color="#10b981" />
              <Text className="text-[10px] font-semibold text-emerald-500">Screen</Text>
            </View>
          ) : null}
          {handRaised ? (
            <View className="w-6 h-6 rounded-full bg-amber-500/20 items-center justify-center">
              <Hand size={12} color="#f59e0b" />
            </View>
          ) : null}
        </View>
      ) : null}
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
          {isDeafened ? (
            <HeadphoneOff size={12} color="#ef4444" />
          ) : !isMicEnabled ? (
            <MicOff size={12} color="#ef4444" />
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
            color:
              isDeafened || !isMicEnabled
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
    </Pressable>
    {participantSheet}
    </>
  );
}

function StripParticipantChip({
  identity,
  fallbackName,
  isLocal,
  isSpeaking,
  isMicEnabled,
  handRaised,
  cameraTrack,
  facingMode = 'user',
  onPress,
}: {
  identity: string;
  fallbackName?: string;
  isLocal: boolean;
  isSpeaking: boolean;
  isMicEnabled: boolean;
  handRaised?: boolean;
  cameraTrack?: TrackReference;
  facingMode?: 'user' | 'environment';
  onPress?: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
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
    : userQuery.data?.name || userQuery.data?.username || fallbackName || 'Member';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={
        isSpeaking
          ? { borderWidth: 2, borderColor: shared.storyUnviewed }
          : undefined
      }
      className="w-24 h-28 rounded-xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center p-2 relative"
    >
      {cameraTrack ? (
        <VideoTrack
          trackRef={cameraTrack}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          mirror={isLocal && facingMode === 'user'}
          zOrder={0}
        />
      ) : (
        <Avatar uri={avatarUri} name={rawName} size="md" />
      )}
      {handRaised ? (
        <View className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-amber-500/90 items-center justify-center">
          <Hand size={10} color="#ffffff" />
        </View>
      ) : null}
      <View className="absolute bottom-1.5 left-1.5 right-1.5 flex-row items-center justify-between gap-1 rounded-md bg-black/70 px-1.5 py-0.5">
        <Text className="text-[10px] font-semibold text-white flex-1" numberOfLines={1}>
          {rawName}
        </Text>
        {!isMicEnabled ? (
          <MicOff size={10} color="#f87171" />
        ) : (
          <Mic size={10} color={isSpeaking ? shared.storyUnviewed : palette.onPrimary} />
        )}
      </View>
    </Pressable>
  );
}

function SpotlightTrackView({
  trackRef,
  isLocal,
  facingMode,
  isSpeaking,
  previewLocalScreen,
  onTogglePreviewLocalScreen,
  onStopScreenShare,
  onUnpin,
}: {
  trackRef: TrackReference;
  isLocal: boolean;
  facingMode: 'user' | 'environment';
  isSpeaking: boolean;
  previewLocalScreen?: boolean;
  onTogglePreviewLocalScreen?: () => void;
  onStopScreenShare?: () => void;
  onUnpin?: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const userQuery = useQuery({
    queryKey: ['user', trackRef.participant.identity],
    queryFn: () => profileApi.getUserById(trackRef.participant.identity),
    enabled: Boolean(trackRef.participant.identity) && !isLocal,
    staleTime: 120_000,
  });
  const isScreenShare = trackRef.source === Track.Source.ScreenShare;
  const label = isLocal
    ? isScreenShare
      ? 'Your Screen'
      : 'Your Camera'
    : userQuery.data?.name ||
      userQuery.data?.username ||
      trackRef.participant.name ||
      'Participant';

  // Avoid infinite recursive mirror when locally sharing the screen unless user explicitly toggles preview
  if (isLocal && isScreenShare && !previewLocalScreen) {
    return (
      <View className="flex-1 rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low border border-emerald-500/35 items-center justify-center px-6 gap-4 relative">
        {onUnpin ? (
          <Pressable
            onPress={onUnpin}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/45 items-center justify-center"
            accessibilityLabel="Back to participant grid"
          >
            <PinOff size={14} color="#ffffff" />
          </Pressable>
        ) : null}
        <View className="w-16 h-16 rounded-full bg-emerald-500/15 items-center justify-center">
          <Monitor size={30} color="#10b981" />
        </View>
        <View className="items-center gap-1">
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface text-center">
            You&apos;re sharing your screen
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            Everyone in this room can see your display live. Switch apps anytime while sharing stays active.
          </Text>
        </View>
        <View className="flex-row items-center gap-2.5">
          {onTogglePreviewLocalScreen ? (
            <Pressable
              onPress={onTogglePreviewLocalScreen}
              className="px-4 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex-row items-center gap-1.5"
            >
              <Eye size={14} color={palette.onSurface} />
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Preview
              </Text>
            </Pressable>
          ) : null}
          {onStopScreenShare ? (
            <Pressable
              onPress={onStopScreenShare}
              className="px-4 py-2 rounded-full bg-red-600 flex-row items-center gap-1.5"
            >
              <MonitorOff size={14} color="#ffffff" />
              <Text className="text-xs font-semibold text-white">Stop Sharing</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View
      style={
        isSpeaking
          ? { borderWidth: 2, borderColor: shared.storyUnviewed }
          : undefined
      }
      className="flex-1 rounded-2xl overflow-hidden bg-black relative"
    >
      <VideoTrack
        trackRef={trackRef}
        style={StyleSheet.absoluteFill}
        objectFit={isScreenShare ? 'contain' : 'cover'}
        mirror={isLocal && !isScreenShare && facingMode === 'user'}
        zOrder={0}
      />
      <View className="absolute top-3 left-3 flex-row items-center gap-1.5">
        {isScreenShare ? (
          <View className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600/90">
            <Monitor size={11} color="#ffffff" />
            <Text className="text-[11px] font-semibold text-white">Screen Share</Text>
          </View>
        ) : null}
      </View>
      <View className="absolute top-3 right-3 flex-row items-center gap-1.5">
        {isLocal && isScreenShare && onTogglePreviewLocalScreen ? (
          <Pressable
            onPress={onTogglePreviewLocalScreen}
            className="px-2.5 h-8 rounded-full bg-black/65 items-center justify-center"
            accessibilityLabel="Hide local screen share preview"
          >
            <Text className="text-[11px] font-semibold text-white">Hide Preview</Text>
          </Pressable>
        ) : null}
        {onUnpin ? (
          <Pressable
            onPress={onUnpin}
            className="w-8 h-8 rounded-full bg-black/65 items-center justify-center"
            accessibilityLabel="Back to participant grid"
          >
            <PinOff size={14} color="#ffffff" />
          </Pressable>
        ) : null}
      </View>
      <View className="absolute bottom-3 left-3 flex-row items-center gap-1.5 px-3 py-1 rounded-full bg-black/70">
        <Text className="text-xs font-semibold text-white">{label}</Text>
        {!trackRef.participant.isMicrophoneEnabled ? (
          <MicOff size={11} color="#f87171" />
        ) : isSpeaking ? (
          <Mic size={11} color={shared.storyUnviewed} />
        ) : null}
      </View>
    </View>
  );
}

function VoiceRoomBridge({
  title,
  subtitle,
  isSpaceVoice,
  spaceId,
  channelId,
  callId,
  canPublish,
  serverMuted,
  serverDeafened,
  isAfkChannel,
  audioSessionReady,
  audioRoute,
  intentionalLeaveRef,
  onDefaultAudioRoute,
  onConnectionQualityChange,
}: {
  title: string;
  subtitle: string;
  isSpaceVoice: boolean;
  spaceId?: string;
  channelId?: string;
  callId?: string;
  canPublish: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  isAfkChannel: boolean;
  audioSessionReady: boolean;
  audioRoute: 'speaker' | 'earpiece' | 'bluetooth' | 'headset';
  intentionalLeaveRef: React.MutableRefObject<boolean>;
  onDefaultAudioRoute: (route: 'speaker' | 'earpiece' | 'bluetooth' | 'headset') => void;
  onConnectionQualityChange: (quality: ConnectionQuality) => void;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const room = useRoomContext();
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isScreenShareEnabled } = useLocalParticipant();
  const voiceDeafened = useCallStore((s) => s.voiceDeafened);
  const reconnectTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = React.useRef(0);
  const reconnectingLoopRef = React.useRef(false);
  const hasConnectedOnceRef = React.useRef(false);
  const dupRetryDoneRef = React.useRef(false);

  const effectiveDeafened = voiceDeafened || serverDeafened;
  const muted = !isMicrophoneEnabled || serverMuted || effectiveDeafened || isAfkChannel;

  // Sync live local mic/deafen/screen state into global store for minimized bar & drawer
  const prevMutedRef = React.useRef<boolean | null>(null);
  const prevScreenRef = React.useRef<boolean | null>(null);
  React.useEffect(() => {
    useCallStore.getState().setVoiceMicMuted(muted);
    if (prevMutedRef.current !== null && prevMutedRef.current !== muted) {
      soundEffects.play(muted ? 'mute' : 'unmute');
    }
    prevMutedRef.current = muted;
  }, [muted]);

  React.useEffect(() => {
    useCallStore.getState().setVoiceScreenSharing(isScreenShareEnabled);
    if (prevScreenRef.current !== null && prevScreenRef.current !== isScreenShareEnabled) {
      soundEffects.play(isScreenShareEnabled ? 'screen_share_on' : 'screen_share_off');
    }
    prevScreenRef.current = isScreenShareEnabled;
  }, [isScreenShareEnabled]);

  React.useEffect(() => {
    if (serverDeafened) {
      useCallStore.getState().setVoiceDeafened(true);
    }
  }, [serverDeafened]);

  // Enforce server mute / deafen / AFK on local mic
  React.useEffect(() => {
    if ((serverMuted || effectiveDeafened || isAfkChannel) && isMicrophoneEnabled) {
      void localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    }
  }, [serverMuted, effectiveDeafened, isAfkChannel, isMicrophoneEnabled, localParticipant]);

  // Enforce deafen muting across all remote participants even while minimized
  React.useEffect(() => {
    if (!room) return;
    for (const remote of room.remoteParticipants.values()) {
      for (const pub of remote.audioTrackPublications.values()) {
        try {
          pub.setEnabled(!effectiveDeafened);
          const track = pub.audioTrack as { setVolume?: (vol: number) => void } | undefined;
          track?.setVolume?.(effectiveDeafened ? 0 : 1);
        } catch {
          // Ignore track state errors
        }
      }
    }
  }, [room, effectiveDeafened, participants]);

  // Pick Bluetooth/Headset automatically on session start if present
  React.useEffect(() => {
    if (!audioSessionReady || Platform.OS !== 'android') return;
    let cancelled = false;
    void AudioSession.getAudioOutputs()
      .then((outputs) => {
        if (cancelled || !Array.isArray(outputs)) return;
        if (outputs.includes('bluetooth')) {
          onDefaultAudioRoute('bluetooth');
        } else if (outputs.includes('headset')) {
          onDefaultAudioRoute('headset');
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [audioSessionReady, onDefaultAudioRoute]);

  // Apply chosen output route once AudioSession has started
  React.useEffect(() => {
    if (!audioSessionReady) return;
    const targetOutput =
      Platform.OS === 'ios'
        ? audioRoute === 'speaker'
          ? 'force_speaker'
          : 'default'
        : audioRoute;
    void AudioSession.selectAudioOutput(targetOutput).catch(() => undefined);
  }, [audioSessionReady, audioRoute]);

  // Keep Android foreground microphone service alive — keyed ONLY on session identity
  // (title/subtitle updates MUST NOT stop/restart the service while backgrounded)
  const sessionKeyForService = isSpaceVoice ? `vc:${spaceId}:${channelId}` : `call:${callId}`;
  const notifTitleRef = React.useRef(title);
  const notifBodyRef = React.useRef(subtitle);
  notifTitleRef.current = title;
  notifBodyRef.current = subtitle;
  React.useEffect(() => {
    if (Platform.OS !== 'android') return;
    soundEffects.setInCall(true);
    const notifTitle = isSpaceVoice
      ? `#${notifTitleRef.current.replace(/^#/, '')}`
      : notifTitleRef.current;
    const notifBody = isSpaceVoice
      ? `Voice · ${notifBodyRef.current}`
      : notifBodyRef.current;
    VoiceKeepAliveNative?.start?.(notifTitle, notifBody);
    return () => {
      soundEffects.setInCall(false);
      VoiceKeepAliveNative?.stop?.();
    };
  }, [isSpaceVoice, sessionKeyForService]);

  // Initialize local mic & camera ONCE per session (never on reconnect or remote mode_changed)
  const didInitLocalMediaRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!room || !audioSessionReady) return;
    const mediaKey = isSpaceVoice ? `vc:${spaceId}:${channelId}` : `call:${callId}`;
    if (didInitLocalMediaRef.current === mediaKey) return;
    if (room.state !== ConnectionState.Connected) return;
    didInitLocalMediaRef.current = mediaKey;

    const st = useCallStore.getState();
    const shouldEnableMic =
      canPublish &&
      !serverMuted &&
      !serverDeafened &&
      !isAfkChannel &&
      !st.voiceMicMuted &&
      !st.voiceDeafened;
    void localParticipant.setMicrophoneEnabled(shouldEnableMic).catch(() => undefined);

    // Only auto-enable camera if this session explicitly STARTED as a video call/VC
    const startedAsVideo = isSpaceVoice
      ? Boolean(st.activeVoice?.initialVideo)
      : st.callState.kind === 'active' && st.callState.mode === 'video' && st.callState.initialCameraEnabled !== false;
    if (startedAsVideo && !isAfkChannel) {
      void (async () => {
        const perm = await ensureMediaPermissions(true);
        if (!perm.cameraOk) {
          showToast('Camera Permission Needed', 'Allow camera access to share video.', 'error');
          return;
        }
        await localParticipant.setCameraEnabled(true).catch(() => undefined);
      })();
    }
  }, [
    room,
    audioSessionReady,
    isSpaceVoice,
    spaceId,
    channelId,
    callId,
    canPublish,
    serverMuted,
    serverDeafened,
    isAfkChannel,
    localParticipant,
    showToast,
  ]);

  // Subscribe to Room connection, quality, disconnect recovery, and participant updates
  React.useEffect(() => {
    if (!room) return;

    const clearReconnectTimer = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      reconnectingLoopRef.current = false;
    };

    const isSessionStillCurrent = (): boolean => {
      const st = useCallStore.getState();
      if (isSpaceVoice) {
        return Boolean(st.activeVoice && st.activeVoice.channelId === channelId);
      }
      return st.callState.kind === 'active' && st.callState.callId === callId;
    };

    const scheduleTransientReconnect = () => {
      if (reconnectingLoopRef.current || intentionalLeaveRef.current || !isSessionStillCurrent()) {
        return;
      }
      reconnectingLoopRef.current = true;
      useCallStore.getState().setVoiceConnectionState('reconnecting');

      const attemptNext = async () => {
        if (!isSessionStillCurrent() || intentionalLeaveRef.current) {
          clearReconnectTimer();
          return;
        }
        const idx = reconnectAttemptRef.current;
        if (idx >= TRANSIENT_RECONNECT_DELAYS_MS.length) {
          clearReconnectTimer();
          showToast('Voice Disconnected', 'Lost connection to voice server.', 'error');
          if (isSpaceVoice) {
            void useCallStore.getState().leaveSpaceVoice();
          } else {
            void useCallStore.getState().hangUpCall();
          }
          return;
        }
        const delayMs = TRANSIENT_RECONNECT_DELAYS_MS[idx];
        reconnectAttemptRef.current = idx + 1;

        reconnectTimerRef.current = setTimeout(async () => {
          reconnectTimerRef.current = null;
          if (!isSessionStillCurrent() || intentionalLeaveRef.current) {
            clearReconnectTimer();
            return;
          }
          const outcome = isSpaceVoice
            ? await useCallStore.getState().reconnectSpaceVoice()
            : await useCallStore.getState().reconnectActiveCall();

          if (outcome === 'reconnected') {
            clearReconnectTimer();
            return;
          }
          if (outcome === 'ended') {
            clearReconnectTimer();
            showToast('Voice Ended', 'This voice session has ended.', 'error');
            if (isSpaceVoice) {
              void useCallStore.getState().leaveSpaceVoice();
            } else {
              void useCallStore.getState().hangUpCall();
            }
            return;
          }
          void attemptNext();
        }, delayMs);
      };

      void attemptNext();
    };

    const handleConnectionState = (state: ConnectionState) => {
      if (state === ConnectionState.Connected) {
        const isFirstConnect = !hasConnectedOnceRef.current;
        hasConnectedOnceRef.current = true;
        dupRetryDoneRef.current = false;
        reconnectAttemptRef.current = 0;
        clearReconnectTimer();
        soundEffects.stopRingback();
        if (isFirstConnect) {
          soundEffects.play(isSpaceVoice ? 'vc_join' : 'call_connect');
        }
        useCallStore.getState().setVoiceConnectionState('connected');
      } else if (
        state === ConnectionState.Reconnecting ||
        state === ConnectionState.SignalReconnecting
      ) {
        useCallStore.getState().setVoiceConnectionState('reconnecting');
      } else if (state === ConnectionState.Connecting) {
        useCallStore.getState().setVoiceConnectionState('connecting');
      }
    };

    const handleDisconnected = (reason?: DisconnectReason) => {
      if (intentionalLeaveRef.current || !isSessionStillCurrent()) {
        clearReconnectTimer();
        return;
      }

      if (reason === DisconnectReason.CLIENT_INITIATED) {
        clearReconnectTimer();
        return;
      }

      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        // Ignore a transient self-collision during initial connect/handover by retrying once
        if (!hasConnectedOnceRef.current && !dupRetryDoneRef.current) {
          dupRetryDoneRef.current = true;
          scheduleTransientReconnect();
          return;
        }
        clearReconnectTimer();
        showToast('Moved Device', 'Voice connected from another device.', 'error');
        if (isSpaceVoice) {
          useCallStore.getState().clearActiveVoiceLocal();
        } else {
          useCallStore.getState().resetCall();
        }
        return;
      }

      if (
        reason === DisconnectReason.PARTICIPANT_REMOVED ||
        reason === DisconnectReason.ROOM_DELETED ||
        reason === DisconnectReason.USER_REJECTED
      ) {
        clearReconnectTimer();
        showToast(
          'Removed from Voice',
          reason === DisconnectReason.PARTICIPANT_REMOVED
            ? 'You were disconnected by a moderator.'
            : 'Voice room was closed.',
          'error'
        );
        if (isSpaceVoice) {
          void useCallStore.getState().leaveSpaceVoice();
        } else {
          void useCallStore.getState().hangUpCall();
        }
        return;
      }

      // Transient network/signal/tunnel drop: recover smoothly instead of auto-leaving
      scheduleTransientReconnect();
    };

    const handleQuality = (quality: ConnectionQuality, participant: { isLocal?: boolean }) => {
      if (participant?.isLocal) {
        onConnectionQualityChange(quality);
      }
    };

    const invalidateSpaceState = () => {
      if (isSpaceVoice && spaceId && channelId) {
        void queryClient.invalidateQueries({
          queryKey: ['space-voice-state', spaceId, channelId],
        });
      }
    };

    const handleParticipantJoined = () => {
      soundEffects.play('vc_join');
      invalidateSpaceState();
    };
    const handleParticipantLeft = () => {
      soundEffects.play('vc_leave');
      invalidateSpaceState();
    };

    handleConnectionState(room.state);
    room.on(RoomEvent.ConnectionStateChanged, handleConnectionState);
    room.on(RoomEvent.Disconnected, handleDisconnected);
    room.on(RoomEvent.ConnectionQualityChanged, handleQuality);
    room.on(RoomEvent.TrackMuted, invalidateSpaceState);
    room.on(RoomEvent.TrackUnmuted, invalidateSpaceState);
    room.on(RoomEvent.TrackSubscribed, invalidateSpaceState);
    room.on(RoomEvent.TrackUnsubscribed, invalidateSpaceState);
    room.on(RoomEvent.LocalTrackPublished, invalidateSpaceState);
    room.on(RoomEvent.LocalTrackUnpublished, invalidateSpaceState);
    room.on(RoomEvent.ParticipantConnected, handleParticipantJoined);
    room.on(RoomEvent.ParticipantDisconnected, handleParticipantLeft);

    // Retry immediately if user unlocks phone or brings app back while reconnecting
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (
        nextState === 'active' &&
        room.state === ConnectionState.Disconnected &&
        isSessionStillCurrent() &&
        !intentionalLeaveRef.current &&
        !reconnectingLoopRef.current
      ) {
        reconnectAttemptRef.current = 0;
        scheduleTransientReconnect();
      }
    });

    return () => {
      clearReconnectTimer();
      appStateSub.remove();
      room.off(RoomEvent.ConnectionStateChanged, handleConnectionState);
      room.off(RoomEvent.Disconnected, handleDisconnected);
      room.off(RoomEvent.ConnectionQualityChanged, handleQuality);
      room.off(RoomEvent.TrackMuted, invalidateSpaceState);
      room.off(RoomEvent.TrackUnmuted, invalidateSpaceState);
      room.off(RoomEvent.TrackSubscribed, invalidateSpaceState);
      room.off(RoomEvent.TrackUnsubscribed, invalidateSpaceState);
      room.off(RoomEvent.LocalTrackPublished, invalidateSpaceState);
      room.off(RoomEvent.LocalTrackUnpublished, invalidateSpaceState);
      room.off(RoomEvent.ParticipantConnected, handleParticipantJoined);
      room.off(RoomEvent.ParticipantDisconnected, handleParticipantLeft);
    };
  }, [
    room,
    isSpaceVoice,
    spaceId,
    channelId,
    callId,
    queryClient,
    intentionalLeaveRef,
    onConnectionQualityChange,
    showToast,
  ]);

  // Also ensure mic obeys canPublish transitions cleanly
  React.useEffect(() => {
    if (!canPublish && isMicrophoneEnabled) {
      void localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    }
  }, [canPublish, isMicrophoneEnabled, localParticipant]);

  return null;
}

function LiveRoomStage({
  title,
  subtitle,
  isSpaceVoice,
  spaceId,
  canPublish,
  canPublishVideo,
  videoLimitReached,
  serverMuted,
  serverDeafened,
  isAfkChannel,
  audioRoute,
  connectionQuality,
  onToggleSpeaker,
  onMinimize,
  onLeave,
}: {
  title: string;
  subtitle: string;
  isSpaceVoice: boolean;
  spaceId?: string;
  canPublish: boolean;
  canPublishVideo: boolean;
  videoLimitReached: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  isAfkChannel: boolean;
  audioRoute: 'speaker' | 'earpiece' | 'bluetooth' | 'headset';
  connectionQuality: ConnectionQuality;
  onToggleSpeaker: () => void;
  onMinimize: () => void;
  onLeave: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const { showToast } = useToast();
  const room = useRoomContext();
  const participants = useParticipants();
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  const voiceDeafened = useCallStore((s) => s.voiceDeafened);
  const voiceConnectionState = useCallStore((s) => s.voiceConnectionState);
  const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('user');
  const [pendingMic, setPendingMic] = React.useState(false);
  const [pendingScreenShare, setPendingScreenShare] = React.useState(false);
  const [previewLocalScreen, setPreviewLocalScreen] = React.useState(false);
  const [handRaised, setHandRaised] = React.useState(false);
  const [invitePending, setInvitePending] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [pinnedKey, setPinnedKey] = React.useState<string | null>(null);
  const [, setRoomTick] = React.useState(0);
  const preDeafenMicRef = React.useRef<boolean | null>(null);

  const elapsed = useElapsedSeconds(undefined, true);
  const effectiveDeafened = voiceDeafened || serverDeafened;
  const muted = !isMicrophoneEnabled || serverMuted || effectiveDeafened || isAfkChannel;
  const camEnabled = isCameraEnabled;
  const speakerOn = audioRoute === 'speaker';

  React.useEffect(() => {
    if (!room) return;
    const bump = () => setRoomTick((t) => t + 1);
    room.on(RoomEvent.TrackMuted, bump);
    room.on(RoomEvent.TrackUnmuted, bump);
    room.on(RoomEvent.TrackSubscribed, bump);
    room.on(RoomEvent.TrackUnsubscribed, bump);
    room.on(RoomEvent.LocalTrackPublished, bump);
    room.on(RoomEvent.LocalTrackUnpublished, bump);
    room.on(RoomEvent.ActiveSpeakersChanged, bump);
    room.on(RoomEvent.ParticipantConnected, bump);
    room.on(RoomEvent.ParticipantDisconnected, bump);
    room.on(RoomEvent.ParticipantMetadataChanged, bump);
    return () => {
      room.off(RoomEvent.TrackMuted, bump);
      room.off(RoomEvent.TrackUnmuted, bump);
      room.off(RoomEvent.TrackSubscribed, bump);
      room.off(RoomEvent.TrackUnsubscribed, bump);
      room.off(RoomEvent.LocalTrackPublished, bump);
      room.off(RoomEvent.LocalTrackUnpublished, bump);
      room.off(RoomEvent.ActiveSpeakersChanged, bump);
      room.off(RoomEvent.ParticipantConnected, bump);
      room.off(RoomEvent.ParticipantDisconnected, bump);
      room.off(RoomEvent.ParticipantMetadataChanged, bump);
    };
  }, [room]);

  const toggleDeafen = async () => {
    if (serverDeafened) {
      showToast('Server deafened', 'A moderator has deafened you in this space.', 'error');
      return;
    }
    const next = !voiceDeafened;
    useCallStore.getState().setVoiceDeafened(next);
    if (next) {
      preDeafenMicRef.current = isMicrophoneEnabled;
      if (isMicrophoneEnabled) {
        await localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      }
    } else if (preDeafenMicRef.current && canPublish && !serverMuted && !isAfkChannel) {
      preDeafenMicRef.current = null;
      await localParticipant.setMicrophoneEnabled(true).catch(() => undefined);
    }
  };

  const toggleMic = async () => {
    if (pendingMic) return;
    if (serverMuted) {
      showToast('Server muted', 'A moderator has muted your microphone.', 'error');
      return;
    }
    if (serverDeafened) {
      showToast('Server deafened', 'A moderator has deafened you in this space.', 'error');
      return;
    }
    if (isAfkChannel) {
      showToast('AFK Channel', 'Microphone is disabled in the AFK channel.', 'error');
      return;
    }
    if (!canPublish) {
      showToast('Muted', 'You do not have speak permission in this channel.', 'error');
      return;
    }
    if (voiceDeafened) {
      useCallStore.getState().setVoiceDeafened(false);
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
    if (isAfkChannel || !canPublishVideo) {
      showToast(
        'Camera Unavailable',
        videoLimitReached
          ? 'Video participant limit reached in this room.'
          : 'You do not have video permission in this channel.',
        'error'
      );
      return;
    }
    const next = !camEnabled;
    if (next) {
      const perm = await ensureMediaPermissions(true);
      if (!perm.cameraOk) {
        showToast('Camera Permission Needed', 'Allow camera access in Settings to turn on video.', 'error');
        return;
      }
      const st = useCallStore.getState().callState;
      if (st.kind === 'active' && st.mode === 'audio') {
        try {
          await useCallStore.getState().upgradeCallToVideo();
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
    try {
      await localParticipant.setCameraEnabled(next);
      if (!next) setFacingMode('user');
    } catch (err) {
      showToast(
        'Camera Error',
        err instanceof Error ? err.message : 'Could not toggle camera.',
        'error'
      );
    }
  };

  const toggleScreenShare = async () => {
    if (pendingScreenShare) return;
    if (isAfkChannel || !canPublishVideo) {
      showToast(
        'Screen Share Unavailable',
        videoLimitReached
          ? 'Video participant limit reached in this room.'
          : 'You do not have screen share permission in this channel.',
        'error'
      );
      return;
    }
    const next = !isScreenShareEnabled;
    setPendingScreenShare(true);
    try {
      if (next) {
        await ensureNotificationPermission();
        const st = useCallStore.getState().callState;
        if (st.kind === 'active' && st.mode === 'audio') {
          await useCallStore.getState().upgradeCallToVideo().catch(() => undefined);
        }
      } else {
        setPreviewLocalScreen(false);
      }
      await localParticipant.setScreenShareEnabled(next, { audio: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/NotAllowedError|AbortError|cancel/i.test(msg)) {
        showToast('Screen Share Error', msg || 'Could not toggle screen share.', 'error');
      }
    } finally {
      setPendingScreenShare(false);
    }
  };

  const flipCamera = async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    const pub = localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub?.track as { restartTrack?: (opts: { facingMode: string }) => Promise<void> } | undefined;
    if (!track?.restartTrack) {
      showToast('Camera Flip Unavailable', 'Could not switch camera right now.', 'error');
      return;
    }
    try {
      await track.restartTrack({ facingMode: next });
      setFacingMode(next);
    } catch {
      showToast('Camera Flip Failed', 'Could not switch between front and back camera.', 'error');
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
      (t.source === Track.Source.ScreenShare || t.participant.isCameraEnabled)
  );
  const screenTracks = activeTracks.filter((t) => t.source === Track.Source.ScreenShare);
  const screenTrackByIdentity = new Map<string, TrackReference>();
  for (const t of screenTracks) {
    screenTrackByIdentity.set(t.participant.identity, t);
  }
  const cameraTrackByIdentity = new Map<string, TrackReference>();
  for (const t of activeTracks) {
    if (t.source === Track.Source.Camera) {
      cameraTrackByIdentity.set(t.participant.identity, t);
    }
  }

  const trackKey = (t: TrackReference) => `${t.participant.identity}:${t.source}`;
  const spotlightTrack =
    (pinnedKey ? activeTracks.find((t) => trackKey(t) === pinnedKey) : null) ??
    screenTracks[0] ??
    null;

  const audioRouteLabel =
    audioRoute === 'bluetooth'
      ? 'Bluetooth'
      : audioRoute === 'headset'
        ? 'Headset'
        : audioRoute === 'speaker'
          ? 'Speaker'
          : 'Earpiece';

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
              <AudioLines
                size={16}
                color={
                  voiceConnectionState === 'reconnecting'
                    ? '#f59e0b'
                    : shared.storyUnviewed
                }
              />
              <Text
                className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                numberOfLines={1}
              >
                {title.replace(/^#/, '')}
              </Text>
              {connectionQuality === ConnectionQuality.Poor ? (
                <View className="px-1.5 py-0.5 rounded bg-amber-500/20 flex-row items-center gap-1">
                  <Wifi size={10} color="#f59e0b" />
                  <Text className="text-[10px] font-semibold text-amber-500">Weak</Text>
                </View>
              ) : null}
            </View>
            <Text
              className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
              numberOfLines={1}
            >
              {voiceConnectionState === 'reconnecting'
                ? `${subtitle} · Reconnecting...`
                : voiceConnectionState === 'connecting'
                  ? `${subtitle} · Connecting...`
                  : isSpaceVoice
                    ? `${subtitle} · ${serverMuted ? 'Server Muted · ' : ''}${formatCallDuration(elapsed)}`
                    : `${subtitle} · ${formatCallDuration(elapsed)}`}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={onToggleSpeaker}
            className={`w-9 h-9 rounded-full items-center justify-center ${
              speakerOn
                ? 'bg-light-surface-container dark:bg-dark-surface-container'
                : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant/40 dark:border-dark-outline-variant/40'
            }`}
            accessibilityLabel={speakerOn ? 'Switch to earpiece' : 'Switch to speaker'}
          >
            {speakerOn ? (
              <Volume2 size={17} color={palette.onSurface} />
            ) : (
              <Phone size={15} color={palette.onSurfaceVariant} />
            )}
          </Pressable>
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

      {voiceConnectionState === 'reconnecting' ? (
        <View className="mx-4 mb-2 rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2 flex-row items-center gap-2">
          <Wifi size={14} color="#f59e0b" />
          <Text className="text-xs font-medium text-amber-400 flex-1">
            Network interrupted — keeping your seat and reconnecting...
          </Text>
        </View>
      ) : null}

      {/* MAIN STAGE: SPOTLIGHT OR 2-COLUMN PARTICIPANT GRID (VIDEO + AUDIO) */}
      <View className="flex-1 px-4 pb-24">
        {spotlightTrack ? (
          <View className="flex-1 gap-3">
            <SpotlightTrackView
              trackRef={spotlightTrack}
              isLocal={spotlightTrack.participant.isLocal}
              facingMode={facingMode}
              isSpeaking={spotlightTrack.participant.isSpeaking}
              previewLocalScreen={previewLocalScreen}
              onTogglePreviewLocalScreen={() => setPreviewLocalScreen((v) => !v)}
              onStopScreenShare={() => void toggleScreenShare()}
              onUnpin={() => setPinnedKey(null)}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="max-h-32 shrink-0"
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {participants.map((p) => {
                const cam = cameraTrackByIdentity.get(p.identity);
                const chipMicEnabled = p.isLocal ? !muted : p.isMicrophoneEnabled;
                return (
                  <StripParticipantChip
                    key={p.sid}
                    identity={p.identity}
                    fallbackName={p.name}
                    isLocal={p.isLocal}
                    isSpeaking={p.isSpeaking}
                    isMicEnabled={chipMicEnabled}
                    handRaised={p.isLocal ? handRaised : hasHandRaised(p.metadata)}
                    cameraTrack={
                      cam && trackKey(cam) !== trackKey(spotlightTrack) ? cam : undefined
                    }
                    facingMode={facingMode}
                    onPress={cam ? () => setPinnedKey(trackKey(cam)) : undefined}
                  />
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 14, paddingTop: 4, paddingBottom: 16 }}
          >
            {/* Stage Section Header */}
            <View className="flex-row items-center justify-between px-0.5">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                In Voice · {participants.length}
              </Text>
              <Text
                style={{ color: shared.storyUnviewed }}
                className="text-xs font-mono font-medium"
              >
                {audioRouteLabel}
              </Text>
            </View>

            {/* 2-Column Participant Grid (Live Video + Audio Cards together) */}
            <View className="flex-row flex-wrap justify-between gap-y-2.5">
              {participants.map((p) => {
                const cam = cameraTrackByIdentity.get(p.identity);
                const scr = screenTrackByIdentity.get(p.identity);
                const tileMicEnabled = p.isLocal ? !muted : p.isMicrophoneEnabled;
                const spotlightTarget = scr ?? cam;
                return (
                  <ParticipantTile
                    key={p.sid}
                    identity={p.identity}
                    fallbackName={p.name}
                    isLocal={p.isLocal}
                    isSpeaking={p.isSpeaking}
                    isMicEnabled={tileMicEnabled}
                    isDeafened={p.isLocal ? effectiveDeafened : false}
                    isScreenSharing={Boolean(scr)}
                    handRaised={p.isLocal ? handRaised : hasHandRaised(p.metadata)}
                    cameraTrack={cam}
                    facingMode={facingMode}
                    onPressVideo={
                      spotlightTarget ? () => setPinnedKey(trackKey(spotlightTarget)) : undefined
                    }
                  />
                );
              })}
            </View>

            {/* Hand Raise Strip */}
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 flex-row items-center justify-between gap-2">
              <Text
                className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                numberOfLines={1}
              >
                {participants.length} in room · Tap video to spotlight
              </Text>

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
      </View>

      {/* BOTTOM FLOATING GLASS AUDIO CONTROLS */}
      <View className="absolute bottom-5 left-3 right-3 bg-light-surface-container-high/95 dark:bg-dark-surface-container-high/95 rounded-full px-2.5 py-2 flex-row items-center justify-between border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xl">
        <Pressable
          onPress={() => void toggleMic()}
          className={`w-10 h-10 rounded-full items-center justify-center active:opacity-80 ${
            muted
              ? 'bg-red-500/20'
              : 'bg-light-primary dark:bg-dark-primary'
          }`}
          accessibilityLabel={muted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {muted ? (
            <MicOff size={18} color="#ef4444" />
          ) : (
            <Mic size={18} color={palette.onPrimary} />
          )}
        </Pressable>

        <Pressable
          onPress={() => void toggleDeafen()}
          className={`w-10 h-10 rounded-full items-center justify-center active:opacity-80 ${
            effectiveDeafened
              ? 'bg-red-500/20'
              : 'bg-light-surface-container dark:bg-dark-surface-container'
          }`}
          accessibilityLabel={effectiveDeafened ? 'Undeafen audio' : 'Deafen audio'}
        >
          {effectiveDeafened ? (
            <HeadphoneOff size={18} color="#ef4444" />
          ) : (
            <Headphones size={18} color={palette.onSurface} />
          )}
        </Pressable>

        <Pressable
          onPress={() => void toggleCam()}
          className={`w-10 h-10 rounded-full items-center justify-center active:opacity-80 ${
            camEnabled
              ? 'bg-light-primary dark:bg-dark-primary'
              : 'bg-light-surface-container dark:bg-dark-surface-container'
          }`}
          accessibilityLabel="Toggle camera"
        >
          {camEnabled ? (
            <Video size={18} color={palette.onPrimary} />
          ) : (
            <VideoOff size={18} color={palette.onSurface} />
          )}
        </Pressable>

        <Pressable
          onPress={() => void toggleScreenShare()}
          disabled={pendingScreenShare}
          className={`w-10 h-10 rounded-full items-center justify-center active:opacity-80 ${
            isScreenShareEnabled
              ? 'bg-emerald-600'
              : 'bg-light-surface-container dark:bg-dark-surface-container'
          }`}
          accessibilityLabel={isScreenShareEnabled ? 'Stop screen share' : 'Share screen'}
        >
          {isScreenShareEnabled ? (
            <MonitorOff size={18} color="#ffffff" />
          ) : (
            <Monitor size={18} color={palette.onSurface} />
          )}
        </Pressable>

        <Pressable
          onPress={onMinimize}
          className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
          accessibilityLabel="Open room chat"
        >
          <MessageSquare size={18} color={palette.onSurface} />
        </Pressable>

        <Pressable
          onPress={onLeave}
          className="px-3.5 h-10 rounded-full bg-light-error-container dark:bg-dark-error-container flex-row items-center gap-1.5 active:opacity-80"
          accessibilityLabel="Leave voice room"
        >
          <PhoneOff size={15} color={palette.onErrorContainer} />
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
  const voiceConnectionState = useCallStore((s) => s.voiceConnectionState);
  const voiceScreenSharing = useCallStore((s) => s.voiceScreenSharing);
  const voiceMicMuted = useCallStore((s) => s.voiceMicMuted);
  const voiceDeafened = useCallStore((s) => s.voiceDeafened);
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

  const statusTag =
    voiceConnectionState === 'reconnecting'
      ? 'Reconnecting...'
      : voiceScreenSharing
        ? 'Sharing Screen'
        : voiceDeafened
          ? 'Deafened'
          : voiceMicMuted
            ? 'Muted'
            : formatCallDuration(elapsed);

  return (
    <View
      style={{
        paddingTop: Math.max(insets.top, 24) + 4,
        backgroundColor: voiceConnectionState === 'reconnecting' ? '#d97706' : '#059669',
      }}
      className="px-4 pb-2.5 flex-row items-center justify-between"
    >
      <Pressable
        onPress={() => setMinimized(false)}
        className="flex-row items-center gap-2 flex-1 mr-3"
      >
        <View className="w-2 h-2 rounded-full bg-white" />
        <Text className="text-xs font-bold text-white flex-1" numberOfLines={1}>
          Tap to return · {title}
        </Text>
        <Text className="text-xs font-semibold text-white/90">{statusTag}</Text>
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
  const voiceMicMuted = useCallStore((s) => s.voiceMicMuted);
  const reconnectNonce = useCallStore((s) => s.reconnectNonce);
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
  const isSpaceVoice = callState.kind !== 'active' && Boolean(activeVoice);
  const liveUrl = callState.kind === 'active' ? callState.livekitUrl : activeVoice?.livekitUrl;
  const liveToken = callState.kind === 'active' ? callState.token : activeVoice?.token;
  const liveVideo =
    callState.kind === 'active'
      ? callState.mode === 'video'
      : Boolean(activeVoice?.initialVideo);
  const canPublish =
    callState.kind === 'active'
      ? true
      : Boolean(activeVoice?.canPublish) &&
        !activeVoice?.serverMuted &&
        !activeVoice?.isAfkChannel;
  const canPublishVideo =
    callState.kind === 'active'
      ? true
      : Boolean(activeVoice?.canPublishVideo) && !activeVoice?.isAfkChannel;

  const roomSessionKey =
    callState.kind === 'active'
      ? `call:${callState.callId}:${reconnectNonce}`
      : activeVoice
        ? `voice:${activeVoice.channelId}:${reconnectNonce}`
        : 'none';

  const stageTitle =
    callState.kind === 'active'
      ? callState.isGroup
        ? 'Group Call'
        : peerName
      : activeVoice?.channelName || 'Voice';
  const stageSubtitle =
    callState.kind === 'active'
      ? callState.mode === 'video'
        ? 'Video Call'
        : 'Voice Call'
      : activeVoice?.spaceName || 'Space Voice';

  const [audioSessionReady, setAudioSessionReady] = React.useState(false);
  const [audioRoute, setAudioRoute] = React.useState<'speaker' | 'earpiece' | 'bluetooth' | 'headset'>(
    liveVideo || isSpaceVoice ? 'speaker' : 'earpiece'
  );
  const [connectionQuality, setConnectionQuality] = React.useState<ConnectionQuality>(
    ConnectionQuality.Good
  );
  const intentionalLeaveRef = React.useRef(false);

  const baseSessionId = isSpaceVoice
    ? `vc:${activeVoice?.spaceId}:${activeVoice?.channelId}`
    : callState.kind === 'active'
    ? `call:${callState.callId}`
    : 'none';

  // Only reset audio route when switching to a genuinely NEW call/VC session
  // (never on reconnectNonce or liveVideo flip from Screen Share / remote mode_changed)
  React.useEffect(() => {
    intentionalLeaveRef.current = false;
    setConnectionQuality(ConnectionQuality.Good);
    if (baseSessionId !== 'none') {
      setAudioRoute(liveVideo || isSpaceVoice ? 'speaker' : 'earpiece');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseSessionId]);

  React.useEffect(() => {
    if (!isLiveSession) {
      setAudioSessionReady(false);
      return;
    }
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
        if (active) setAudioSessionReady(true);
      }
    })();
    return () => {
      active = false;
      setAudioSessionReady(false);
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, [isLiveSession]);

  const handleLeaveSession = React.useCallback(() => {
    intentionalLeaveRef.current = true;
    if (callState.kind === 'active') {
      void hangUpCall();
    } else {
      void leaveSpaceVoice();
    }
  }, [callState.kind, hangUpCall, leaveSpaceVoice]);

  const handleToggleSpeaker = React.useCallback(() => {
    setAudioRoute((prev) => (prev === 'speaker' ? 'earpiece' : 'speaker'));
  }, []);

  const showFullModal =
    callState.kind === 'incoming' ||
    callState.kind === 'outgoing' ||
    (isLiveSession && !minimized);

  const handleRoomError = React.useCallback(
    (err: Error) => {
      if (!/reconnect|signal/i.test(err.message || '')) {
        showToast('Connection Issue', err.message || 'Voice connection error.', 'error');
      }
    },
    [showToast]
  );

  return (
    <>
      {/* Mount LiveKitRoom outside Modal so minimizing or screen-share consent dialogs never tear down the room */}
      {isLiveSession && liveUrl && liveToken && audioSessionReady ? (
        <LiveKitRoom
          key={roomSessionKey}
          serverUrl={liveUrl}
          token={liveToken}
          connect={true}
          audio={false}
          video={false}
          options={LIVEKIT_ROOM_OPTIONS}
          connectOptions={LIVEKIT_CONNECT_OPTIONS}
          onError={handleRoomError}
        >
          <VoiceRoomBridge
            title={stageTitle}
            subtitle={stageSubtitle}
            isSpaceVoice={isSpaceVoice}
            spaceId={isSpaceVoice ? activeVoice?.spaceId : undefined}
            channelId={isSpaceVoice ? activeVoice?.channelId : undefined}
            callId={callState.kind === 'active' ? callState.callId : undefined}
            canPublish={canPublish}
            serverMuted={isSpaceVoice ? Boolean(activeVoice?.serverMuted) : false}
            serverDeafened={isSpaceVoice ? Boolean(activeVoice?.serverDeafened) : false}
            isAfkChannel={isSpaceVoice ? Boolean(activeVoice?.isAfkChannel) : false}
            audioSessionReady={audioSessionReady}
            audioRoute={audioRoute}
            intentionalLeaveRef={intentionalLeaveRef}
            onDefaultAudioRoute={setAudioRoute}
            onConnectionQualityChange={setConnectionQuality}
          />
          <Modal
            visible={showFullModal}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setMinimized(true)}
          >
            <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
              <LiveRoomStage
                title={stageTitle}
                subtitle={stageSubtitle}
                isSpaceVoice={isSpaceVoice}
                spaceId={isSpaceVoice ? activeVoice?.spaceId : undefined}
                canPublish={canPublish}
                canPublishVideo={canPublishVideo}
                videoLimitReached={isSpaceVoice ? Boolean(activeVoice?.videoLimitReached) : false}
                serverMuted={isSpaceVoice ? Boolean(activeVoice?.serverMuted) : false}
                serverDeafened={isSpaceVoice ? Boolean(activeVoice?.serverDeafened) : false}
                isAfkChannel={isSpaceVoice ? Boolean(activeVoice?.isAfkChannel) : false}
                audioRoute={audioRoute}
                connectionQuality={connectionQuality}
                onToggleSpeaker={handleToggleSpeaker}
                onMinimize={() => setMinimized(true)}
                onLeave={handleLeaveSession}
              />
            </SafeAreaProvider>
          </Modal>
        </LiveKitRoom>
      ) : null}

      {/* Incoming / Outgoing / Connecting Ringing Overlay */}
      <Modal
        visible={
          callState.kind === 'incoming' ||
          callState.kind === 'outgoing' ||
          (callState.kind === 'active' && !liveToken)
        }
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (callState.kind === 'incoming') void rejectIncomingCall();
          else void hangUpCall();
        }}
      >
        <SafeAreaProvider style={{ flex: 1, backgroundColor: '#070b14' }}>
          <Screen
            edges={['top', 'bottom', 'left', 'right']}
            className="bg-[#070b14] justify-between py-12 px-6"
          >
            {/* Subtle ambient glow backdrop */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: '22%',
                alignSelf: 'center',
                width: 280,
                height: 280,
                borderRadius: 140,
                backgroundColor:
                  callState.kind === 'incoming'
                    ? 'rgba(16, 185, 129, 0.12)'
                    : 'rgba(59, 130, 246, 0.12)',
              }}
            />

            {/* Top Call Type Badge */}
            <View className="items-center gap-2.5 mt-4">
              <View className="px-4 py-1.5 rounded-full bg-white/5 border border-white/10 flex-row items-center gap-2">
                {callState.kind !== 'idle' && callState.mode === 'video' ? (
                  <Video size={14} color="#34d399" />
                ) : (
                  <Phone size={14} color="#34d399" />
                )}
                <Text className="text-xs font-semibold tracking-wide text-white/90">
                  {callState.kind === 'active'
                    ? 'Connecting…'
                    : callState.kind === 'incoming'
                      ? callState.mode === 'video'
                        ? 'Incoming Video Call'
                        : 'Incoming Voice Call'
                      : callState.kind === 'outgoing' && callState.mode === 'video'
                        ? 'Outgoing Video Call'
                        : 'Outgoing Voice Call'}
                </Text>
              </View>
              <Text className="font-mono text-xs text-white/50">
                {callState.kind === 'active'
                  ? 'Joining encrypted voice room…'
                  : callState.kind === 'incoming'
                    ? 'Ringing · Nebron Voice'
                    : `Ringing · ${formatCallDuration(outgoingElapsed)}`}
              </Text>
            </View>

            {/* Center Caller Identity */}
            <View className="items-center gap-5 my-auto">
              <View className="items-center justify-center">
                <View
                  style={{
                    padding: 12,
                    borderRadius: 999,
                    backgroundColor: 'rgba(52, 211, 153, 0.08)',
                    borderWidth: 1,
                    borderColor: 'rgba(52, 211, 153, 0.22)',
                  }}
                >
                  <View
                    style={{
                      padding: 6,
                      borderRadius: 999,
                      backgroundColor: 'rgba(52, 211, 153, 0.16)',
                    }}
                  >
                    <Avatar uri={peerQuery.data?.avatarUrl} name={peerName} size="xl" />
                  </View>
                </View>
                <View
                  style={{ backgroundColor: '#10b981' }}
                  className="absolute bottom-2 right-2 w-8 h-8 rounded-full items-center justify-center border-2 border-[#070b14]"
                >
                  <AudioLines size={15} color="#ffffff" />
                </View>
              </View>

              <View className="items-center gap-1.5">
                <View className="flex-row items-center gap-1.5">
                  <Text className="text-[28px] font-bold tracking-tight text-white">
                    {peerName}
                  </Text>
                  {peerQuery.data?.verified ? (
                    <BadgeCheck size={19} color="#38bdf8" />
                  ) : null}
                </View>
                {peerQuery.data?.username ? (
                  <Text className="font-mono text-sm text-white/55">
                    @{peerQuery.data.username}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Bottom Ringing Actions */}
            {callState.kind === 'incoming' ? (
              <View className="flex-row items-center justify-around px-4 mb-6">
                <Pressable
                  onPress={() => void rejectIncomingCall()}
                  className="items-center gap-2.5 active:opacity-80"
                >
                  <View className="w-[72px] h-[72px] rounded-full bg-red-500 items-center justify-center shadow-lg">
                    <PhoneOff size={28} color="#ffffff" />
                  </View>
                  <Text className="text-xs font-semibold text-white/75">
                    Decline
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void (async () => {
                      await ensureMediaPermissions(callState.mode === 'video');
                      try {
                        await acceptIncomingCall();
                      } catch (err) {
                        showToast(
                          'Could Not Join Call',
                          err instanceof Error ? err.message : 'Please try again.',
                          'error'
                        );
                      }
                    })();
                  }}
                  className="items-center gap-2.5 active:opacity-85"
                >
                  <View className="w-[72px] h-[72px] rounded-full bg-emerald-500 items-center justify-center shadow-lg">
                    {callState.mode === 'video' ? (
                      <Video size={28} color="#ffffff" />
                    ) : (
                      <Phone size={28} color="#ffffff" />
                    )}
                  </View>
                  <Text className="text-xs font-semibold text-white">
                    Accept
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="flex-row items-center justify-center gap-4 px-4 mb-6">
                <Pressable
                  onPress={() =>
                    useCallStore.getState().setVoiceMicMuted(!useCallStore.getState().voiceMicMuted)
                  }
                  className="items-center gap-1.5 active:opacity-80"
                >
                  <View
                    className={`w-14 h-14 rounded-full items-center justify-center ${
                      voiceMicMuted ? 'bg-white' : 'bg-white/15'
                    }`}
                  >
                    {voiceMicMuted ? (
                      <MicOff size={22} color="#09090b" />
                    ) : (
                      <Mic size={22} color="#ffffff" />
                    )}
                  </View>
                  <Text className="text-[11px] font-medium text-white/75">
                    {voiceMicMuted ? 'Unmute' : 'Mute'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleToggleSpeaker}
                  className="items-center gap-1.5 active:opacity-80"
                >
                  <View
                    className={`w-14 h-14 rounded-full items-center justify-center ${
                      audioRoute === 'speaker' ? 'bg-white' : 'bg-white/15'
                    }`}
                  >
                    <Volume2
                      size={22}
                      color={audioRoute === 'speaker' ? '#09090b' : '#ffffff'}
                    />
                  </View>
                  <Text className="text-[11px] font-medium text-white/75">
                    {audioRoute === 'speaker' ? 'Speaker' : 'Earpiece'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void hangUpCall()}
                  className="items-center gap-1.5 active:opacity-80"
                >
                  <View className="w-16 h-16 rounded-full bg-red-500 items-center justify-center shadow-lg">
                    <PhoneOff size={26} color="#ffffff" />
                  </View>
                  <Text className="text-[11px] font-semibold text-white/85">
                    {callState.kind === 'active' ? 'End' : 'Cancel'}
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
