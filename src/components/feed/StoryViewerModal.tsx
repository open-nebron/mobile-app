import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as Haptics from 'expo-haptics';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Pause,
  Play,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { storiesApi } from '@/lib/stories-api';
import { SHARED_COLORS } from '@/lib/theme';
import type { ShareTarget } from '@/lib/share-utils';
import type { StoryGroup } from '@/types';

function StoryVideoPlayer({
  uri,
  paused,
  muted,
  onFinish,
}: {
  uri: string;
  paused: boolean;
  muted: boolean;
  onFinish: () => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = muted;
    if (!paused) p.play();
  });

  React.useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  React.useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);

  useEventListener(player, 'playToEnd', onFinish);

  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: '100%' }}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  onClose,
}: {
  groups: StoryGroup[];
  initialGroupIndex: number | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [groupIndex, setGroupIndex] = React.useState(0);
  const [storyIndex, setStoryIndex] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [isHolding, setIsHolding] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [viewersOpen, setViewersOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [replyText, setReplyText] = React.useState('');
  const [replyFocused, setReplyFocused] = React.useState(false);
  const [sendingReply, setSendingReply] = React.useState(false);
  const [likedLocal, setLikedLocal] = React.useState(false);

  const progressAnim = React.useRef(new Animated.Value(0)).current;
  const heartBurst = React.useRef(new Animated.Value(0)).current;

  const visible = initialGroupIndex !== null && groups.length > 0;
  const activeGroup = visible ? groups[groupIndex] : undefined;
  const activeStory = activeGroup?.stories[storyIndex];

  // Initialize starting group & first unviewed story when opened
  React.useEffect(() => {
    if (initialGroupIndex === null || groups.length === 0) return;
    const clampedGroup = Math.max(0, Math.min(initialGroupIndex, groups.length - 1));
    setGroupIndex(clampedGroup);
    const target = groups[clampedGroup];
    const firstUnviewed = target?.stories.findIndex((s) => !s.viewedByMe) ?? 0;
    setStoryIndex(firstUnviewed >= 0 ? firstUnviewed : 0);
    setIsPaused(false);
    setIsHolding(false);
    setViewersOpen(false);
    setDeleteOpen(false);
    setReplyText('');
    setLikedLocal(false);
  }, [initialGroupIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset local reaction state when story changes
  React.useEffect(() => {
    setLikedLocal(false);
    setReplyText('');
  }, [activeStory?.id]);

  // Mark story viewed
  React.useEffect(() => {
    if (!visible || !activeStory) return;
    storiesApi.viewStory(activeStory.id).catch(() => undefined);
  }, [activeStory?.id, visible]);

  const handleNext = React.useCallback(() => {
    if (!activeGroup) {
      onClose();
      return;
    }
    if (storyIndex + 1 < activeGroup.stories.length) {
      setStoryIndex((i) => i + 1);
    } else if (groupIndex + 1 < groups.length) {
      setGroupIndex((g) => g + 1);
      setStoryIndex(0);
    } else {
      onClose();
    }
  }, [activeGroup, groupIndex, groups.length, onClose, storyIndex]);

  const handlePrev = React.useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
    } else if (groupIndex > 0) {
      const prevIdx = groupIndex - 1;
      setGroupIndex(prevIdx);
      const prevLen = groups[prevIdx]?.stories.length ?? 1;
      setStoryIndex(Math.max(0, prevLen - 1));
    }
  }, [groupIndex, groups, storyIndex]);

  const effectivelyPaused =
    isPaused || isHolding || viewersOpen || deleteOpen || replyFocused || Boolean(shareTarget);

  // Progress bar animation for image stories
  React.useEffect(() => {
    if (!visible || !activeStory) return;
    progressAnim.setValue(0);
    if (activeStory.mediaType === 'video') {
      if (!effectivelyPaused) {
        const anim = Animated.timing(progressAnim, {
          toValue: 1,
          duration: Math.max(4000, (activeStory.duration || 15) * 1000),
          easing: Easing.linear,
          useNativeDriver: false,
        });
        anim.start();
        return () => anim.stop();
      }
      return;
    }

    if (effectivelyPaused) return;
    const durationMs = Math.max(4000, (activeStory.duration || 5) * 1000);
    const anim = Animated.timing(progressAnim, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) handleNext();
    });
    return () => anim.stop();
  }, [activeStory?.id, effectivelyPaused, handleNext, progressAnim, visible]);

  const viewersQuery = useQuery({
    queryKey: ['story-viewers', activeStory?.id],
    queryFn: () => storiesApi.getStoryViewers(activeStory!.id),
    enabled: Boolean(viewersOpen && activeGroup?.isMine && activeStory?.id),
  });

  const handleHeartReaction = async () => {
    if (!activeGroup || activeGroup.isMine) return;
    setLikedLocal(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    heartBurst.setValue(0);
    Animated.timing(heartBurst, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    try {
      const conv = await chatApi.createDirect(activeGroup.userId);
      if (conv.conversationId) {
        await chatApi.sendMessageHttp(conv.conversationId, '❤️ Reacted to your story');
      }
    } catch {
      // keep optimistic visual heart burst
    }
  };

  const handleSendReply = async () => {
    if (!activeGroup || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const conv = await chatApi.createDirect(activeGroup.userId);
      if (conv.conversationId) {
        await chatApi.sendMessageHttp(conv.conversationId, replyText.trim());
      }
      setReplyText('');
      setReplyFocused(false);
      showToast('Reply sent', `Sent to @${activeGroup.username}`, 'success');
    } catch (err) {
      showToast(
        'Reply failed',
        err instanceof Error ? err.message : 'Could not send story reply.',
        'error'
      );
    } finally {
      setSendingReply(false);
    }
  };

  const handleShareStory = () => {
    if (!activeGroup || !activeStory) return;
    setShareTarget({
      kind: 'story',
      storyId: activeStory.id,
      userId: activeGroup.userId,
      username: activeGroup.username,
      caption: activeStory.caption,
    });
  };

  const handleDeleteStory = async () => {
    if (!activeStory || deleting) return;
    setDeleting(true);
    try {
      await storiesApi.deleteStory(activeStory.id);
      setDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['stories'] });
      showToast('Story deleted', undefined, 'success');
      if (activeGroup && activeGroup.stories.length > 1) {
        setStoryIndex((idx) => Math.min(idx, activeGroup.stories.length - 2));
      } else {
        onClose();
      }
    } catch (err) {
      showToast(
        'Delete failed',
        err instanceof Error ? err.message : 'Could not delete story.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  if (!visible || !activeGroup || !activeStory) return null;

  const timeAgo = activeStory.createdAt
    ? formatDistanceToNowStrict(new Date(activeStory.createdAt), { addSuffix: true })
    : '';

  const heartOpacity = heartBurst.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 1, 0],
  });
  const heartTranslateY = heartBurst.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -140],
  });

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="bg-black">
        <View className="flex-1 bg-black relative">
          {/* Story Media Surface */}
          <View className="flex-1 items-center justify-center">
            {activeStory.mediaType === 'video' ? (
              <StoryVideoPlayer
                key={activeStory.id}
                uri={activeStory.mediaUrl}
                paused={effectivelyPaused}
                muted={isMuted}
                onFinish={handleNext}
              />
            ) : (
              <Image
                source={{ uri: activeStory.mediaUrl }}
                className="w-full h-full"
                resizeMode="contain"
              />
            )}

            {/* Tap Left/Right + Long-Press Hold-to-Pause */}
            <View className="absolute inset-0 flex-row">
              <Pressable
                className="flex-1"
                onPress={handlePrev}
                onLongPress={() => setIsHolding(true)}
                onPressOut={() => setIsHolding(false)}
              />
              <Pressable
                className="flex-[2]"
                onPress={handleNext}
                onLongPress={() => setIsHolding(true)}
                onPressOut={() => setIsHolding(false)}
              />
            </View>

            {/* Hold / Pause Pill Indicator */}
            {isHolding || isPaused ? (
              <View
                pointerEvents="none"
                className="absolute self-center px-3.5 py-1.5 rounded-full bg-dark-surface/80 border border-dark-outline-variant"
              >
                <Text className="text-xs font-semibold text-dark-on-surface">Paused</Text>
              </View>
            ) : null}

            {/* Floating Heart Burst */}
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 120,
                right: 64,
                opacity: heartOpacity,
                transform: [{ translateY: heartTranslateY }],
              }}
            >
              <Heart size={36} color={SHARED_COLORS.likeActive} fill={SHARED_COLORS.likeActive} />
            </Animated.View>
          </View>

          {/* Top Progress Bars + Author Header */}
          <View className="absolute top-12 left-4 right-4 gap-3">
            <View className="flex-row gap-1.5">
              {activeGroup.stories.map((s, idx) => (
                <View
                  key={s.id}
                  className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
                >
                  {idx < storyIndex ? (
                    <View className="h-full w-full bg-white" />
                  ) : idx === storyIndex ? (
                    <Animated.View
                      style={{
                        height: '100%',
                        backgroundColor: '#ffffff',
                        width: progressAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0%', '100%'],
                        }),
                      }}
                    />
                  ) : null}
                </View>
              ))}
            </View>

            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() => {
                  onClose();
                  router.push(`/users/${activeGroup.userId}` as never);
                }}
                className="flex-row items-center gap-2.5 flex-1 mr-2"
              >
                <Avatar
                  uri={activeGroup.avatarUrl}
                  name={activeGroup.name || activeGroup.username}
                  size="sm"
                />
                <View className="flex-1">
                  <View className="flex-row items-center gap-1">
                    <Text className="text-sm font-semibold text-white" numberOfLines={1}>
                      {activeGroup.isMine ? 'You' : activeGroup.name || activeGroup.username}
                    </Text>
                    {activeGroup.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                  </View>
                  <Text className="text-[11px] text-white/75">{timeAgo}</Text>
                </View>
              </Pressable>

              <View className="flex-row items-center gap-1">
                <Pressable
                  onPress={() => setIsPaused((p) => !p)}
                  className="w-8 h-8 rounded-full bg-black/45 items-center justify-center"
                >
                  {isPaused ? <Play size={15} color="#ffffff" /> : <Pause size={15} color="#ffffff" />}
                </Pressable>

                {activeStory.mediaType === 'video' ? (
                  <Pressable
                    onPress={() => setIsMuted((m) => !m)}
                    className="w-8 h-8 rounded-full bg-black/45 items-center justify-center"
                  >
                    {isMuted ? (
                      <VolumeX size={15} color="#ffffff" />
                    ) : (
                      <Volume2 size={15} color="#ffffff" />
                    )}
                  </Pressable>
                ) : null}

                {activeGroup.isMine ? (
                  <Pressable
                    onPress={() => setDeleteOpen(true)}
                    className="w-8 h-8 rounded-full bg-black/45 items-center justify-center"
                  >
                    <Trash2 size={15} color="#f87171" />
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={onClose}
                  className="w-8 h-8 rounded-full bg-black/45 items-center justify-center"
                >
                  <X size={18} color="#ffffff" />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Group Prev / Next quick pills on upper sides when multiple groups exist */}
          {groupIndex > 0 ? (
            <Pressable
              onPress={() => {
                setGroupIndex((g) => Math.max(0, g - 1));
                setStoryIndex(0);
              }}
              className="absolute left-2 top-1/2 -mt-4 w-7 h-7 rounded-full bg-black/35 items-center justify-center"
            >
              <ChevronLeft size={16} color="#ffffff" />
            </Pressable>
          ) : null}
          {groupIndex + 1 < groups.length ? (
            <Pressable
              onPress={() => {
                setGroupIndex((g) => Math.min(groups.length - 1, g + 1));
                setStoryIndex(0);
              }}
              className="absolute right-2 top-1/2 -mt-4 w-7 h-7 rounded-full bg-black/35 items-center justify-center"
            >
              <ChevronRight size={16} color="#ffffff" />
            </Pressable>
          ) : null}

          {/* Bottom Caption + Seen By (Own) or Reply/Heart/Share (Peer) */}
          <View className="px-4 py-3 pb-7 bg-black/80 border-t border-white/10 gap-2.5">
            {activeStory.caption ? (
              <Text className="text-sm text-white text-center leading-snug px-2">
                {activeStory.caption}
              </Text>
            ) : null}

            {activeGroup.isMine ? (
              <View className="flex-row items-center justify-between pt-1">
                <Pressable
                  onPress={() => setViewersOpen(true)}
                  className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2"
                >
                  <Eye size={14} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white">
                    Seen by {activeStory.viewerCount ?? 0}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void handleShareStory();
                  }}
                  className="w-9 h-9 rounded-full bg-white/15 items-center justify-center"
                >
                  <Share2 size={16} color="#ffffff" />
                </Pressable>
              </View>
            ) : (
              <View className="flex-row items-center gap-2">
                <TextInput
                  value={replyText}
                  onChangeText={setReplyText}
                  onFocus={() => setReplyFocused(true)}
                  onBlur={() => setReplyFocused(false)}
                  placeholder={`Reply to @${activeGroup.username}...`}
                  placeholderTextColor="#a1a1aa"
                  editable={!sendingReply}
                  className="flex-1 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm text-white"
                />
                {replyText.trim() ? (
                  <Pressable
                    disabled={sendingReply}
                    onPress={() => {
                      void handleSendReply();
                    }}
                    className="w-9 h-9 rounded-full bg-blue-500 items-center justify-center"
                  >
                    {sendingReply ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Send size={15} color="#ffffff" />
                    )}
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    void handleHeartReaction();
                  }}
                  className="w-9 h-9 rounded-full bg-white/15 items-center justify-center"
                >
                  <Heart
                    size={16}
                    color={likedLocal ? '#f43f5e' : '#ffffff'}
                    fill={likedLocal ? '#f43f5e' : 'transparent'}
                  />
                </Pressable>
                <Pressable
                  onPress={() => {
                    void handleShareStory();
                  }}
                  className="w-9 h-9 rounded-full bg-white/15 items-center justify-center"
                >
                  <Share2 size={16} color="#ffffff" />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </KeyboardShiftView>

      {/* Own Story Viewers Bottom Sheet */}
      <Modal
        visible={viewersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setViewersOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/60">
          <View className="max-h-[65%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center gap-2">
                <Eye size={18} color="#3b82f6" />
                <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Seen by {viewersQuery.data?.viewerCount ?? activeStory.viewerCount ?? 0}
                </Text>
              </View>
              <Pressable onPress={() => setViewersOpen(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            {viewersQuery.isLoading ? (
              <View className="py-10 items-center">
                <ActivityIndicator />
              </View>
            ) : (
              <FlatList
                data={viewersQuery.data?.viewers || []}
                keyExtractor={(v) => v.userId}
                ListEmptyComponent={
                  <Text className="py-10 text-center text-xs text-zinc-500">
                    No viewers yet.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => {
                      setViewersOpen(false);
                      onClose();
                      router.push(`/users/${item.userId}` as never);
                    }}
                    className="flex-row items-center justify-between py-2.5 border-b border-zinc-100 dark:border-zinc-900"
                  >
                    <View className="flex-row items-center gap-3 flex-1 mr-2">
                      <Avatar
                        uri={item.avatarUrl}
                        name={item.name || item.username}
                        size="sm"
                      />
                      <View className="flex-1">
                        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                          {item.name || item.username}
                        </Text>
                        <Text className="text-xs text-zinc-500" numberOfLines={1}>
                          @{item.username}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-[11px] text-zinc-500">
                      {item.viewedAt
                        ? formatDistanceToNowStrict(new Date(item.viewedAt), { addSuffix: true })
                        : ''}
                    </Text>
                  </Pressable>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={deleteOpen}
        title="Delete story?"
        message="This story will be permanently removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          void handleDeleteStory();
        }}
        onClose={() => setDeleteOpen(false)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Modal>
  );
}
