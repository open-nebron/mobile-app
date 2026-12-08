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
      <View className="h-14 px-4 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View className="flex-row items-center gap-2">
            <Radio size={17} color="#ef4444" />
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Live Streams
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => setGoLiveOpen(true)}
          className="flex-row items-center gap-1 rounded-full bg-red-600 px-3 py-1.5"
        >
          <Plus size={14} color="#ffffff" />
          <Text className="text-xs font-semibold text-white">Go Live</Text>
        </Pressable>
      </View>

      {/* Active Broadcast Host Banner */}
      {myLiveStream ? (
        <View className="mx-4 mt-3 rounded-2xl bg-red-500/10 p-3.5 flex-row items-center justify-between gap-3">
          <View className="flex-1 min-w-0">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-red-500">
              {myLiveStream.status === 'scheduled' ? 'Scheduled Stream' : 'You Are Live'}
            </Text>
            <Text
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5"
              numberOfLines={1}
            >
              {myLiveStream.title} · {formatCompactViewerCount(myLiveStream.viewerCount)} watching
            </Text>
          </View>
          <Pressable
            onPress={() => setEndConfirmOpen(true)}
            className="flex-row items-center gap-1 rounded-full bg-red-600 px-3 py-1.5"
          >
            <Square size={11} color="#ffffff" fill="#ffffff" />
            <Text className="text-xs font-semibold text-white">End</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Filter Pills */}
      <View className="px-4 pt-3 pb-2">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {FILTER_TABS.map((tab) => {
            const selected = activeTab === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setActiveTab(tab.value)}
                className={`rounded-full px-3.5 py-1.5 ${
                  selected
                    ? 'bg-zinc-900 dark:bg-zinc-100'
                    : 'bg-zinc-100 dark:bg-zinc-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    selected
                      ? 'text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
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
        <CardListSkeleton count={4} />
      ) : (
        <FlatList
          data={visibleStreams}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={streamsQuery.isRefetching}
              onRefresh={() => void streamsQuery.refetch()}
              tintColor="#71717a"
            />
          }
          contentContainerClassName="px-4 pt-2 pb-10 gap-3"
          ListEmptyComponent={
            <View className="py-20 items-center gap-2.5 px-6">
              <View className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center">
                <Radio size={22} color="#71717a" />
              </View>
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No live streams right now
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Start your own live broadcast or check back soon for creators going live.
              </Text>
              <Pressable
                onPress={() => setGoLiveOpen(true)}
                className="mt-2 rounded-full bg-zinc-900 dark:bg-zinc-100 px-4 py-2"
              >
                <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                  Go Live Now
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedStream(item)}
              className="overflow-hidden rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 active:opacity-85"
            >
              <View className="h-44 w-full bg-zinc-900 items-center justify-center">
                {item.thumbnailUrl ? (
                  <Image
                    source={{ uri: item.thumbnailUrl }}
                    className="absolute inset-0 w-full h-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Radio size={32} color="#52525b" />
                )}
                <View className="absolute top-3 left-3 flex-row items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5">
                  <Text className="text-[10px] font-bold uppercase text-white">LIVE</Text>
                </View>
                <View className="absolute top-3 right-3 flex-row items-center gap-1 rounded-full bg-black/70 px-2.5 py-0.5">
                  <Eye size={11} color="#ffffff" />
                  <Text className="text-[11px] font-semibold text-white">
                    {formatCompactViewerCount(item.viewerCount)}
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
                    className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <View className="flex-row items-center gap-1 mt-0.5">
                    <Text className="text-xs text-zinc-500 shrink" numberOfLines={1}>
                      @{item.host?.username || 'host'} · {item.category}
                    </Text>
                    {item.host?.verified ? <BadgeCheck size={12} color="#3b82f6" /> : null}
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
        <KeyboardShiftView className="flex-1 bg-white dark:bg-zinc-950">
          <View className="h-14 px-4 pt-1 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2 flex-1 min-w-0 mr-2">
              <View className="rounded-full bg-red-600 px-2 py-0.5">
                <Text className="text-[10px] font-bold text-white">LIVE</Text>
              </View>
              <Text
                className="text-sm font-bold text-zinc-900 dark:text-zinc-100 shrink"
                numberOfLines={1}
              >
                {selectedStream?.title}
              </Text>
            </View>
            <View className="flex-row items-center gap-1">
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
                  className="p-1.5"
                >
                  <Share2 size={18} color="#71717a" />
                </Pressable>
              ) : null}
              <Pressable onPress={() => setSelectedStream(null)} className="p-1.5">
                <X size={20} color="#71717a" />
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

          <View className="flex-row items-center gap-2 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800">
            <MessageSquare size={14} color="#71717a" />
            <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Live Chat
            </Text>
          </View>

          <FlatList
            data={chatQuery.data?.messages ?? []}
            keyExtractor={(msg) => msg.id}
            contentContainerClassName="px-4 py-3 gap-2.5"
            ListEmptyComponent={
              <Text className="text-xs text-zinc-500 text-center py-8">
                Say hello in live chat!
              </Text>
            }
            renderItem={({ item }) => (
              <View className="flex-row items-start gap-2.5">
                <Avatar uri={item.avatarUrl} name={item.name || item.username} size="xs" />
                <View className="flex-1 min-w-0">
                  <Text className="text-xs text-zinc-900 dark:text-zinc-100">
                    <Text className="font-semibold">@{item.username} </Text>
                    {item.body}
                  </Text>
                </View>
              </View>
            )}
          />

          <View className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex-row items-center gap-2">
            <TextInput
              value={chatText}
              onChangeText={setChatText}
              placeholder="Send a live message..."
              placeholderTextColor="#71717a"
              className="flex-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-4 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              onSubmitEditing={() => void handleSendChat()}
            />
            <Pressable
              disabled={!chatText.trim() || sendingChat}
              onPress={() => void handleSendChat()}
              className="w-9 h-9 rounded-full bg-zinc-900 dark:bg-zinc-100 items-center justify-center"
            >
              <Send size={15} color={isDark ? '#18181b' : '#ffffff'} />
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
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 gap-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Go Live
              </Text>
              <Pressable onPress={() => setGoLiveOpen(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            {createdIngest ? (
              <View className="gap-3">
                <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 p-3.5 gap-1.5">
                  <Text className="text-[11px] font-semibold uppercase text-zinc-500">
                    RTMP Ingest URL
                  </Text>
                  <Text selectable className="text-xs text-zinc-900 dark:text-zinc-100">
                    {createdIngest.rtmpUrl || 'rtmp://live.nebron.app/live'}
                  </Text>
                  <Text className="text-[11px] font-semibold uppercase text-zinc-500 mt-2">
                    Stream Key
                  </Text>
                  <Text selectable className="text-xs text-zinc-900 dark:text-zinc-100">
                    {createdIngest.streamKey || createdIngest.roomName}
                  </Text>
                </View>

                <Button
                  loading={startingBroadcast}
                  title="Start Live Broadcast"
                  onPress={() => void handleGoLive(createdIngest.id)}
                />
              </View>
            ) : (
              <View className="gap-3">
                <View>
                  <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Stream Title
                  </Text>
                  <TextInput
                    value={newTitle}
                    onChangeText={setNewTitle}
                    placeholder="Late night Q&A..."
                    placeholderTextColor="#71717a"
                    className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </View>

                <View>
                  <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Category
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                      const active = newCategory === cat;
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setNewCategory(cat)}
                          className={`rounded-full px-3 py-1 ${
                            active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-medium capitalize ${
                              active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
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
                  <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Audience
                  </Text>
                  <View className="flex-row gap-2">
                    {(['everyone', 'followers'] as LiveStreamAudience[]).map((aud) => {
                      const active = newAudience === aud;
                      return (
                        <Pressable
                          key={aud}
                          onPress={() => setNewAudience(aud)}
                          className={`flex-1 rounded-xl py-2 items-center ${
                            active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold capitalize ${
                              active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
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
                  <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Broadcast Source
                  </Text>
                  <View className="flex-row gap-2 mb-3">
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
                          className={`flex-1 rounded-xl py-2 items-center ${
                            active ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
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
