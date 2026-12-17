import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import {
  ArrowLeft,
  BadgeCheck,
  Eye,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  Share2,
  Square,
  SwitchCamera,
  Video,
  X,
} from 'lucide-react-native';
import { resolveLivekitWsUrl } from '@/lib/server-config';
import { useServerStore } from '@/stores/server-store';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useToast } from '@/components/ui/Toast';
import type { ShareTarget } from '@/lib/share-utils';
import {
  formatCompactViewerCount,
  liveApi,
  type CreateLiveStreamResponse,
  type LiveStreamAudience,
  type LiveStreamCategory,
  type LiveStreamDTO,
} from '@/lib/live-api';
import { useAuthStore } from '@/stores/auth-store';
import { useAppTheme } from '@/lib/theme';

type LiveFilterTab = 'all' | 'following' | LiveStreamCategory;

const FILTER_TABS: ReadonlyArray<{ value: LiveFilterTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'following', label: 'Following' },
  { value: 'talk', label: 'Talk' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'music', label: 'Music' },
  { value: 'education', label: 'Education' },
  { value: 'other', label: 'Other' },
];

const CATEGORIES: LiveStreamCategory[] = ['talk', 'gaming', 'music', 'education', 'other'];

function LiveStreamVideoPlayer({
  thumbnailUrl,
  username,
  viewerCount,
  onPressHost,
}: {
  thumbnailUrl?: string | null;
  username?: string | null;
  viewerCount: number;
  onPressHost?: () => void;
}) {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: true,
  });
  const videoTrack = tracks.filter(isTrackReference).find((t) => !t.participant.isLocal);

  if (videoTrack) {
    return (
      <View className="h-56 bg-black relative">
        <VideoTrack trackRef={videoTrack} style={{ flex: 1 }} objectFit="contain" />
        <View className="absolute bottom-2.5 left-3 right-3 flex-row items-center justify-between">
          <Text className="text-xs font-semibold text-white bg-black/60 px-2.5 py-1 rounded-full">
            @{username || 'host'} · {formatCompactViewerCount(viewerCount)} watching
          </Text>
          {onPressHost ? (
            <Pressable onPress={onPressHost} className="rounded-full bg-black/60 px-3 py-1">
              <Text className="text-[11px] font-semibold text-white">Host Profile</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className="h-56 bg-zinc-900 items-center justify-center px-6 gap-2">
      {thumbnailUrl ? (
        <Image
          source={{ uri: thumbnailUrl }}
          className="absolute inset-0 w-full h-full opacity-70"
          resizeMode="cover"
        />
      ) : null}
      <Radio size={30} color="#ffffff" />
      <Text className="text-xs font-semibold text-white text-center">
        @{username || 'host'} · {formatCompactViewerCount(viewerCount)} watching
      </Text>
      {onPressHost ? (
        <Pressable onPress={onPressHost} className="rounded-full bg-white/15 px-3 py-1">
          <Text className="text-[11px] font-semibold text-white">View Host Profile</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function HostBroadcastStage({
  title,
  isLive,
  starting,
  onGoLive,
  onEnd,
}: {
  title: string;
  isLive: boolean;
  starting: boolean;
  onGoLive: () => void;
  onEnd: () => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const localCam = tracks.filter(isTrackReference).find((t) => t.participant.isLocal);
  const [muted, setMuted] = React.useState(false);
  const [facing, setFacing] = React.useState<'user' | 'environment'>('user');

  const toggleMic = async () => {
    const next = !muted;
    setMuted(next);
    await localParticipant.setMicrophoneEnabled(!next).catch(() => undefined);
  };

  const flipCam = async () => {
    const next = facing === 'user' ? 'environment' : 'user';
    setFacing(next);
    const pub = localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub?.track as { restartTrack?: (o: { facingMode: string }) => Promise<void> } | undefined;
    await track?.restartTrack?.({ facingMode: next }).catch(() => undefined);
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="bg-black">
      <View className="flex-row items-center justify-between px-4 py-3 bg-zinc-950/90 border-b border-zinc-900">
        <View className="flex-row items-center gap-2 flex-1 mr-2">
          <View className={`rounded-full px-2.5 py-0.5 ${isLive ? 'bg-red-600' : 'bg-zinc-800'}`}>
            <Text className="text-[10px] font-bold text-white">
              {isLive ? 'LIVE' : 'PREVIEW'}
            </Text>
          </View>
          <Text className="text-sm font-bold text-white" numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Pressable onPress={onEnd} className="rounded-full bg-red-600 px-3.5 py-1.5">
          <Text className="text-xs font-semibold text-white">{isLive ? 'End' : 'Close'}</Text>
        </Pressable>
      </View>

      <View className="flex-1 bg-zinc-950 items-center justify-center">
        {localCam ? (
          <VideoTrack
            trackRef={localCam}
            style={{ width: '100%', height: '100%' }}
            objectFit="cover"
            mirror={facing === 'user'}
          />
        ) : (
          <View className="items-center gap-2">
            <ActivityIndicator color="#ffffff" />
            <Text className="text-xs text-zinc-400">Starting camera...</Text>
          </View>
        )}
      </View>

      <View className="px-5 py-4 bg-zinc-950 border-t border-zinc-900 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => void toggleMic()}
            className={`w-11 h-11 rounded-full items-center justify-center ${
              muted ? 'bg-zinc-100' : 'bg-zinc-900'
            }`}
          >
            {muted ? <MicOff size={18} color="#09090b" /> : <Mic size={18} color="#ffffff" />}
          </Pressable>
          <Pressable
            onPress={() => void flipCam()}
            className="w-11 h-11 rounded-full bg-zinc-900 items-center justify-center"
          >
            <SwitchCamera size={18} color="#ffffff" />
          </Pressable>
        </View>

        {!isLive ? (
          <Button
            loading={starting}
            title="Start Live Broadcast"
            onPress={onGoLive}
          />
        ) : (
          <Button variant="destructive" title="End Live Stream" onPress={onEnd} />
        )}
      </View>
    </Screen>
  );
}

export default function LiveScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isDark = useColorScheme() === 'dark';
  const { palette, shared } = useAppTheme();
  const { showToast } = useToast();
  const currentUserId = useAuthStore((s) => s.user?.userId || '');
  const serverConfig = useServerStore((s) => s.config);

  const [activeTab, setActiveTab] = React.useState<LiveFilterTab>('all');
  const [selectedStream, setSelectedStream] = React.useState<LiveStreamDTO | null>(null);
  const [chatText, setChatText] = React.useState('');
  const [sendingChat, setSendingChat] = React.useState(false);

  const [goLiveOpen, setGoLiveOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<LiveStreamCategory>('talk');
  const [newAudience, setNewAudience] = React.useState<LiveStreamAudience>('everyone');
  const [ingestType, setIngestType] = React.useState<'whip' | 'rtmp'>('whip');
  const [creatingStream, setCreatingStream] = React.useState(false);
  const [createdIngest, setCreatedIngest] = React.useState<CreateLiveStreamResponse | null>(null);
  const [broadcastModalOpen, setBroadcastModalOpen] = React.useState(false);
  const [isBroadcastLive, setIsBroadcastLive] = React.useState(false);
  const [startingBroadcast, setStartingBroadcast] = React.useState(false);

  const [endConfirmOpen, setEndConfirmOpen] = React.useState(false);
  const [endingStream, setEndingStream] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

  const selectedCategory: LiveStreamCategory | undefined =
    activeTab !== 'all' && activeTab !== 'following' ? activeTab : undefined;

  const streamsQuery = useQuery({
    queryKey: ['live-streams', 'directory', selectedCategory ?? 'all'],
    queryFn: () => liveApi.listStreams({ status: 'live', category: selectedCategory, limit: 24 }),
    refetchInterval: 15_000,
  });

  const myStreamsQuery = useQuery({
    queryKey: ['live-streams', 'mine', currentUserId],
    queryFn: () => liveApi.listUserStreams(currentUserId, 5),
    enabled: Boolean(currentUserId),
    refetchInterval: 15_000,
  });

  const chatQuery = useQuery({
    queryKey: ['live-chat', selectedStream?.id],
    queryFn: () => liveApi.listChat(selectedStream!.id, { limit: 40 }),
    enabled: Boolean(selectedStream?.id),
    refetchInterval: 4_000,
  });

  const watchTokenQuery = useQuery({
    queryKey: ['live-watch-token', selectedStream?.id],
    queryFn: () => liveApi.getWatchToken(selectedStream!.id),
    enabled: Boolean(selectedStream?.id),
    retry: 1,
  });

  const myLiveStream = React.useMemo(() => {
    if (!currentUserId) return null;
    const allLive = streamsQuery.data ?? [];
    const mine = myStreamsQuery.data ?? [];
    return (
      allLive.find((s) => s.hostId === currentUserId && s.status === 'live') ??
      mine.find((s) => s.status === 'live' || s.status === 'scheduled') ??
      null
    );
  }, [currentUserId, myStreamsQuery.data, streamsQuery.data]);

  const visibleStreams = React.useMemo(() => {
    const raw = streamsQuery.data ?? [];
    const filtered =
      activeTab === 'following' ? raw.filter((s) => Boolean(s.isFollowingHost)) : raw;
    return [...filtered].sort((a, b) => b.viewerCount - a.viewerCount);
  }, [activeTab, streamsQuery.data]);

  const handleEndMyLive = async () => {
    if (!myLiveStream || endingStream) return;
    setEndingStream(true);
    try {
      await liveApi.endStream(myLiveStream.id, 'host_ended');
      setEndConfirmOpen(false);
      setCreatedIngest(null);
      await queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      showToast('Stream Ended', 'Your live broadcast has stopped.', 'success');
    } catch (err) {
      showToast(
        'End Failed',
        err instanceof Error ? err.message : 'Could not end live stream.',
        'error'
      );
    } finally {
      setEndingStream(false);
    }
  };

  const handleCreateStream = async () => {
    const title = newTitle.trim();
    if (!title || creatingStream) return;
    setCreatingStream(true);
    try {
      if (ingestType === 'whip' && Platform.OS === 'android') {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ]);
      }
      const created = await liveApi.createStream({
        title,
        category: newCategory,
        audience: newAudience,
        ingestType,
      });
      setCreatedIngest(created);
      await queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      if (ingestType === 'whip' && created.token) {
        setGoLiveOpen(false);
        setIsBroadcastLive(false);
        setBroadcastModalOpen(true);
      } else {
        showToast('Stream Created', 'RTMP details ready. Tap Start Broadcast when streaming.', 'success');
      }
    } catch (err) {
      showToast(
        'Create Failed',
        err instanceof Error ? err.message : 'Could not create stream.',
        'error'
      );
    } finally {
      setCreatingStream(false);
    }
  };

  const handleGoLive = async (streamId: string) => {
    if (startingBroadcast) return;
    setStartingBroadcast(true);
    try {
      await liveApi.goLive(streamId, { notifyFollowers: true });
      await queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      setGoLiveOpen(false);
      setIsBroadcastLive(true);
      showToast('You Are Live', 'Followers have been notified.', 'success');
    } catch (err) {
      showToast(
        'Go Live Failed',
        err instanceof Error ? err.message : 'Connect your stream ingest first.',
        'error'
      );
    } finally {
      setStartingBroadcast(false);
    }
  };

  const handleSendChat = async () => {
    const body = chatText.trim();
    if (!selectedStream || !body || sendingChat) return;
    setSendingChat(true);
    try {
      await liveApi.postChat(selectedStream.id, body);
      setChatText('');
      void chatQuery.refetch();
    } catch (err) {
      showToast('Chat Error', err instanceof Error ? err.message : 'Could not send message.', 'error');
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      {/* Header */}
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Live Streams
          </Text>
        </View>
        <Pressable
          onPress={() => setGoLiveOpen(true)}
          style={{ backgroundColor: shared.likeActive }}
          className="flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 active:opacity-85"
        >
          <Radio size={14} color="#ffffff" />
          <Text className="text-xs font-semibold text-white">Go Live</Text>
        </Pressable>
      </View>

      {/* Active Broadcast Host Banner */}
      {myLiveStream ? (
        <View className="mx-4 mt-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3 border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <View className="flex-1 min-w-0">
            <Text
              style={{ color: shared.likeActive }}
              className="font-mono text-[11px] font-bold uppercase tracking-wider"
            >
              {myLiveStream.status === 'scheduled' ? 'Scheduled Stream' : 'You Are Live'}
            </Text>
            <Text
              className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface mt-0.5"
              numberOfLines={1}
            >
              {myLiveStream.title} · {formatCompactViewerCount(myLiveStream.viewerCount)} watching
            </Text>
          </View>
          <Pressable
            onPress={() => setEndConfirmOpen(true)}
            style={{ backgroundColor: shared.likeActive }}
            className="flex-row items-center gap-1 rounded-full px-3 py-1.5 active:opacity-85"
          >
            <Square size={11} color="#ffffff" fill="#ffffff" />
            <Text className="text-xs font-semibold text-white">End</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Filter Pills */}
      <View className="px-4 pt-1 pb-2.5">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {FILTER_TABS.map((tab) => {
            const selected = activeTab === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setActiveTab(tab.value)}
                style={selected ? { backgroundColor: shared.storyUnviewed } : undefined}
                className={`rounded-full px-3.5 py-1.5 ${
                  selected
                    ? ''
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    selected
                      ? 'text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {streamsQuery.isLoading ? (
        <View className="px-4 pt-2">
          <CardListSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={visibleStreams}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={streamsQuery.isRefetching}
              onRefresh={() => void streamsQuery.refetch()}
              tintColor={palette.onSurfaceVariant}
            />
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 12 }}
          ListEmptyComponent={
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2.5">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center">
                <Radio size={20} color={shared.likeActive} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                No live streams right now
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Start your own live broadcast or check back soon for creators going live.
              </Text>
              <Pressable
                onPress={() => setGoLiveOpen(true)}
                style={{ backgroundColor: shared.likeActive }}
                className="mt-1 rounded-full px-4 py-2 active:opacity-85"
              >
                <Text className="text-xs font-semibold text-white">Go Live Now</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedStream(item)}
              className="overflow-hidden rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low active:opacity-85"
            >
              <View className="h-44 w-full bg-dark-surface-container items-center justify-center">
                {item.thumbnailUrl ? (
                  <Image
                    source={{ uri: item.thumbnailUrl }}
                    className="absolute inset-0 w-full h-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Radio size={32} color={palette.onSurfaceVariant} />
                )}
                <View
                  style={{ backgroundColor: shared.likeActive }}
                  className="absolute top-3 left-3 rounded-full px-2.5 py-0.5"
                >
                  <Text className="font-mono text-[11px] font-bold uppercase text-white">LIVE</Text>
                </View>
                <View className="absolute top-3 right-3 flex-row items-center gap-1 rounded-full bg-black/75 px-2.5 py-0.5">
                  <Eye size={11} color="#ffffff" />
                  <Text className="font-mono text-[11px] font-medium text-white">
                    {formatCompactViewerCount(item.viewerCount)} watching
                  </Text>
                </View>
              </View>

              <View className="p-3.5 flex-row items-center gap-3">
                <Avatar
                  uri={item.host?.avatarUrl}
                  name={item.host?.name || item.host?.username}
                  size="sm"
                />
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <View className="flex-row items-center gap-1 mt-0.5">
                    <Text
                      className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant shrink capitalize"
                      numberOfLines={1}
                    >
                      @{item.host?.username || 'host'} · {item.category}
                    </Text>
                    {item.host?.verified ? <BadgeCheck size={13} color={shared.infoBlue} /> : null}
                  </View>
                </View>
              </View>
            </Pressable>
          )}
        />
      )}

      {/* Watch & Live Chat Modal */}
      <Modal
        visible={Boolean(selectedStream)}
        animationType="slide"
        onRequestClose={() => setSelectedStream(null)}
      >
        <KeyboardShiftView mode="modal" className="flex-1 bg-light-background dark:bg-dark-background">
          <View className="h-14 px-4 pt-1 flex-row items-center justify-between bg-light-background dark:bg-dark-background">
            <View className="flex-row items-center gap-2 flex-1 min-w-0 mr-2">
              <View
                style={{ backgroundColor: shared.likeActive }}
                className="rounded-full px-2.5 py-0.5"
              >
                <Text className="font-mono text-[10px] font-bold text-white">LIVE</Text>
              </View>
              <Text
                className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface shrink"
                numberOfLines={1}
              >
                {selectedStream?.title}
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              {selectedStream ? (
                <Pressable
                  onPress={() =>
                    setShareTarget({
                      kind: 'live',
                      streamId: selectedStream.id,
                      title: selectedStream.title,
                      hostUsername: selectedStream.host?.username,
                    })
                  }
                  accessibilityLabel="Share live stream"
                  className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
                >
                  <Share2 size={16} color={palette.onSurfaceVariant} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setSelectedStream(null)}
                className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
              >
                <X size={18} color={palette.onSurface} />
              </Pressable>
            </View>
          </View>

          {watchTokenQuery.data?.token ? (
            <LiveKitRoom
              serverUrl={resolveLivekitWsUrl(serverConfig, watchTokenQuery.data.livekitUrl)}
              token={watchTokenQuery.data.token}
              connect={true}
              audio={false}
              video={false}
            >
              <LiveStreamVideoPlayer
                thumbnailUrl={selectedStream?.thumbnailUrl}
                username={selectedStream?.host?.username}
                viewerCount={selectedStream?.viewerCount || 0}
                onPressHost={
                  selectedStream?.hostId
                    ? () => {
                        const id = selectedStream.hostId;
                        setSelectedStream(null);
                        router.push(`/users/${id}` as never);
                      }
                    : undefined
                }
              />
            </LiveKitRoom>
          ) : (
            <View className="h-56 bg-zinc-900 items-center justify-center px-6 gap-2">
              {selectedStream?.thumbnailUrl ? (
                <Image
                  source={{ uri: selectedStream.thumbnailUrl }}
                  className="absolute inset-0 w-full h-full opacity-70"
                  resizeMode="cover"
                />
              ) : null}
              <Radio size={30} color="#ffffff" />
              <Text className="text-xs font-semibold text-white text-center">
                @{selectedStream?.host?.username || 'host'} ·{' '}
                {formatCompactViewerCount(selectedStream?.viewerCount || 0)} watching
              </Text>
              {selectedStream?.hostId ? (
                <Pressable
                  onPress={() => {
                    const id = selectedStream.hostId;
                    setSelectedStream(null);
                    router.push(`/users/${id}` as never);
                  }}
                  className="rounded-full bg-white/15 px-3 py-1"
                >
                  <Text className="text-[11px] font-semibold text-white">View Host Profile</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <View className="flex-row items-center gap-2 px-4 py-2.5 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <MessageSquare size={14} color={palette.onSurfaceVariant} />
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Live Chat
            </Text>
          </View>

          <FlatList
            data={chatQuery.data?.messages ?? []}
            keyExtractor={(msg) => msg.id}
            contentContainerClassName="px-4 py-3 gap-2.5"
            ListEmptyComponent={
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center py-8">
                Say hello in live chat!
              </Text>
            }
            renderItem={({ item }) => (
              <View className="flex-row items-start gap-2.5">
                <Avatar uri={item.avatarUrl} name={item.name || item.username} size="xs" />
                <View className="flex-1 min-w-0">
                  <Text className="text-xs text-light-on-surface dark:text-dark-on-surface">
                    <Text style={{ color: shared.storyUnviewed }} className="font-semibold">
                      @{item.username}{' '}
                    </Text>
                    {item.body}
                  </Text>
                </View>
              </View>
            )}
          />

          <View className="px-4 py-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex-row items-center gap-2">
            <TextInput
              value={chatText}
              onChangeText={setChatText}
              placeholder="Say something in live chat..."
              placeholderTextColor={palette.onSurfaceVariant}
              className="flex-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-4 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
              onSubmitEditing={() => void handleSendChat()}
            />
            <Pressable
              disabled={!chatText.trim() || sendingChat}
              onPress={() => void handleSendChat()}
              style={{
                backgroundColor: shared.storyUnviewed,
                opacity: !chatText.trim() || sendingChat ? 0.5 : 1,
              }}
              className="w-10 h-10 rounded-full items-center justify-center"
            >
              <Send size={16} color={palette.onPrimary} />
            </Pressable>
          </View>
        </KeyboardShiftView>

        <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
      </Modal>

      {/* Go Live Setup Modal */}
      <Modal
        visible={goLiveOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setGoLiveOpen(false)}
      >
        <View className="flex-1 bg-black/60 justify-end">
          <View className="rounded-t-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-5 gap-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Go Live Setup
              </Text>
              <Pressable
                onPress={() => setGoLiveOpen(false)}
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
              >
                <X size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            {createdIngest ? (
              <View className="gap-3">
                <View className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-3.5 gap-1.5">
                  <Text className="text-[11px] font-semibold uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    RTMP Ingest URL
                  </Text>
                  <Text selectable className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface">
                    {createdIngest.rtmpUrl || 'rtmp://live.nebron.app/live'}
                  </Text>
                  <Text className="text-[11px] font-semibold uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2">
                    Stream Key
                  </Text>
                  <Text selectable className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface">
                    {createdIngest.streamKey || createdIngest.roomName}
                  </Text>
                </View>

                <Pressable
                  disabled={startingBroadcast}
                  onPress={() => void handleGoLive(createdIngest.id)}
                  style={{ backgroundColor: shared.likeActive }}
                  className="w-full py-3 rounded-full items-center justify-center active:opacity-85"
                >
                  <Text className="text-sm font-semibold text-white">
                    {startingBroadcast ? 'Starting...' : 'Start Live Broadcast'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="gap-3">
                <View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                    Stream Title
                  </Text>
                  <TextInput
                    value={newTitle}
                    onChangeText={setNewTitle}
                    placeholder="Late night Q&A..."
                    placeholderTextColor={palette.onSurfaceVariant}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
                  />
                </View>

                <View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                    Category
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                      const active = newCategory === cat;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setNewCategory(cat)}
                          style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                          className={`rounded-full px-3 py-1.5 ${
                            active
                              ? ''
                              : 'bg-light-surface-container dark:bg-dark-surface-container'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold capitalize ${
                              active
                                ? 'text-dark-on-primary'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                    Audience
                  </Text>
                  <View className="flex-row rounded-full bg-light-surface-container dark:bg-dark-surface-container p-1">
                    {(['everyone', 'followers'] as LiveStreamAudience[]).map((aud) => {
                      const active = newAudience === aud;
                      return (
                        <Pressable
                          key={aud}
                          onPress={() => setNewAudience(aud)}
                          className={`flex-1 rounded-full py-2 items-center ${
                            active
                              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                              : ''
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold capitalize ${
                              active
                                ? 'text-light-on-surface dark:text-dark-on-surface'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {aud}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5">
                    Broadcast Source
                  </Text>
                  <View className="flex-row rounded-full bg-light-surface-container dark:bg-dark-surface-container p-1 mb-2">
                    {(
                      [
                        { key: 'whip', label: 'Mobile Camera' },
                        { key: 'rtmp', label: 'OBS / RTMP' },
                      ] as const
                    ).map((src) => {
                      const active = ingestType === src.key;
                      return (
                        <Pressable
                          key={src.key}
                          onPress={() => setIngestType(src.key)}
                          className={`flex-1 rounded-full py-2 items-center ${
                            active
                              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                              : ''
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active
                                ? 'text-light-on-surface dark:text-dark-on-surface'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {src.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Button
                  loading={creatingStream}
                  disabled={!newTitle.trim()}
                  title={ingestType === 'whip' ? 'Open Camera Preview' : 'Create Live Room'}
                  onPress={() => void handleCreateStream()}
                />
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Mobile Camera Broadcast Modal */}
      {broadcastModalOpen && createdIngest?.token ? (
        <Modal
          visible={broadcastModalOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setBroadcastModalOpen(false)}
        >
          <SafeAreaProvider style={{ flex: 1, backgroundColor: '#000000' }}>
            <LiveKitRoom
              serverUrl={resolveLivekitWsUrl(serverConfig, createdIngest.livekitUrl)}
              token={createdIngest.token}
              connect={true}
              audio={true}
              video={true}
            >
              <HostBroadcastStage
                title={newTitle.trim() || 'Live Stream'}
                isLive={isBroadcastLive}
                starting={startingBroadcast}
                onGoLive={() => void handleGoLive(createdIngest.id)}
                onEnd={() => {
                  if (isBroadcastLive) {
                    void liveApi
                      .endStream(createdIngest.id, 'host_ended')
                      .then(() => queryClient.invalidateQueries({ queryKey: ['live-streams'] }))
                      .catch(() => undefined);
                  }
                  setIsBroadcastLive(false);
                  setBroadcastModalOpen(false);
                  setCreatedIngest(null);
                }}
              />
            </LiveKitRoom>
          </SafeAreaProvider>
        </Modal>
      ) : null}

      <ConfirmModal
        visible={endConfirmOpen}
        title="End Live Stream"
        message="Stop your active broadcast and close the live chat room?"
        confirmLabel="End Stream"
        destructive
        onConfirm={() => void handleEndMyLive()}
        onClose={() => setEndConfirmOpen(false)}
      />
    </Screen>
  );
}
