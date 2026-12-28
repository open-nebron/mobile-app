import * as React from 'react';
import {
  ActivityIndicator,
  AppState,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useIsFocused, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Eye,
  EyeOff,
  Film,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music,
  Play,
  Plus,
  Share2,
  ThumbsDown,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import {
  ActionSheetModal,
  ConfirmModal,
  type CustomSheetAction,
} from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { CommentsModal } from '@/components/feed/CommentsModal';
import { RichText } from '@/components/feed/RichText';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useProfile } from '@/hooks/useProfile';
import { analyticsApi } from '@/lib/analytics-api';
import { exploreApi } from '@/lib/explore-api';
import { reelsApi } from '@/lib/reels-api';
import { findReelInLists, mergeReelsWithTarget } from '@/lib/reels-utils';
import { PALETTES, SHARED_COLORS } from '@/lib/theme';
import type { ShareTarget } from '@/lib/share-utils';
import { socialApi } from '@/lib/social-api';
import type { Post, ReelItem, ReelsFeedResponse } from '@/types';

const { height: WINDOW_HEIGHT } = Dimensions.get('window');

type ReelsTab = 'for_you' | 'following';

function reelToCommentPost(reel: ReelItem): Post {
  return {
    id: reel.id,
    contentType: 'reel',
    body: reel.caption || '',
    imageUrl: reel.thumbnailUrl,
    videoUrl: reel.videoUrl,
    likeCount: reel.likeCount,
    commentCount: reel.commentCount,
    saveCount: reel.saveCount,
    shareCount: reel.shareCount,
    likedByViewer: reel.likedByMe,
    savedByViewer: reel.savedByViewer,
    createdAt: reel.createdAt,
    updatedAt: reel.updatedAt,
    author: {
      userId: reel.author.userId,
      username: reel.author.username,
      name: reel.author.name,
      avatarUrl: reel.author.avatarUrl,
      verified: reel.author.verified,
    },
  };
}

function formatReelTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function ReelSlide({
  item,
  isActive,
  screenFocused,
  muted,
  slideHeight,
  bottomInset,
  isOwn,
  isFollowingAuthor,
  onToggleMute,
  onToggleFollow,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onOpenShare,
  onPressAuthor,
  onDeleteReel,
  onHidden,
}: {
  item: ReelItem;
  isActive: boolean;
  screenFocused: boolean;
  muted: boolean;
  slideHeight: number;
  bottomInset: number;
  isOwn: boolean;
  isFollowingAuthor: boolean;
  onToggleMute: () => void;
  onToggleFollow: (authorId: string, currentlyFollowing: boolean) => void;
  onToggleLike: (reel: ReelItem) => void;
  onToggleSave: (reel: ReelItem) => void;
  onOpenComments: (reel: ReelItem) => void;
  onOpenShare: (reel: ReelItem) => void;
  onPressAuthor: (authorId: string) => void;
  onDeleteReel: (reelId: string) => Promise<void>;
  onHidden: (reelId: string) => void;
}) {
  const { showToast } = useToast();
  const [paused, setPaused] = React.useState(false);
  const [expandedCaption, setExpandedCaption] = React.useState(false);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [heartBurst, setHeartBurst] = React.useState(false);
  const lastTapRef = React.useRef(0);
  const prevActiveRef = React.useRef(false);

  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(item.duration || 0);
  const [trackWidth, setTrackWidth] = React.useState(1);
  const [scrubRatio, setScrubRatio] = React.useState<number | null>(null);

  const [liked, setLiked] = React.useState(Boolean(item.likedByMe));
  const [likeCount, setLikeCount] = React.useState(item.likeCount ?? 0);
  const [saved, setSaved] = React.useState(Boolean(item.savedByViewer));
  const [saveCount, setSaveCount] = React.useState(item.saveCount ?? 0);

  React.useEffect(() => {
    setLiked(Boolean(item.likedByMe));
    setLikeCount(item.likeCount ?? 0);
    setSaved(Boolean(item.savedByViewer));
    setSaveCount(item.saveCount ?? 0);
  }, [item.id, item.likedByMe, item.likeCount, item.savedByViewer, item.saveCount]);

  const player = useVideoPlayer(item.videoUrl, (p) => {
    p.loop = true;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.1;
  });

  React.useEffect(() => {
    const sub = player.addListener('timeUpdate', (payload) => {
      if (scrubRatio === null) {
        setCurrentTime(payload.currentTime || 0);
      }
      if (player.duration > 0) {
        setDuration(player.duration);
      }
    });
    return () => {
      sub.remove();
    };
  }, [player, scrubRatio]);

  React.useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  React.useEffect(() => {
    if (isActive && !prevActiveRef.current) {
      try {
        player.currentTime = 0;
      } catch {
        // Ignore if source still loading
      }
      setCurrentTime(0);
      setPaused(false);
    } else if (!isActive && prevActiveRef.current) {
      try {
        player.pause();
        player.currentTime = 0;
      } catch {
        // Ignore
      }
      setCurrentTime(0);
    }
    prevActiveRef.current = isActive;
  }, [isActive, player]);

  React.useEffect(() => {
    if (isActive && screenFocused && !paused) {
      player.play();
    } else {
      player.pause();
    }
  }, [player, isActive, screenFocused, paused]);

  React.useEffect(() => {
    if (!isActive || !screenFocused) return;
    const t = setTimeout(() => {
      reelsApi.recordView(item.id).catch(() => undefined);
      analyticsApi
        .recordImpression({ contentType: 'reel', contentId: item.id, source: 'feed' })
        .catch(() => undefined);
    }, 500);
    return () => clearTimeout(t);
  }, [isActive, screenFocused, item.id]);

  const effectiveDuration = duration > 0 ? duration : Math.max(player.duration || 0, 1);
  const progressRatio =
    scrubRatio !== null
      ? scrubRatio
      : effectiveDuration > 0
        ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
        : 0;

  const ratioFromTouch = (evt: GestureResponderEvent) => {
    const x = evt.nativeEvent.locationX;
    return Math.min(1, Math.max(0, x / Math.max(trackWidth, 1)));
  };

  const handleScrubRelease = (evt: GestureResponderEvent) => {
    const ratio = ratioFromTouch(evt);
    const targetSec = ratio * effectiveDuration;
    try {
      player.currentTime = targetSec;
      setCurrentTime(targetSec);
    } catch {
      // Ignore seek error while loading
    }
    setScrubRatio(null);
  };

  const triggerLike = (forceLike = false) => {
    if (forceLike && liked) return;
    const nextLiked = forceLike ? true : !liked;
    setLiked(nextLiked);
    setLikeCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    onToggleLike({ ...item, likedByMe: forceLike ? false : liked, likeCount });
  };

  const triggerSave = () => {
    const nextSaved = !saved;
    setSaved(nextSaved);
    setSaveCount((c) => Math.max(0, c + (nextSaved ? 1 : -1)));
    onToggleSave({ ...item, savedByViewer: saved, saveCount });
  };

  const handleVideoTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 650);
      triggerLike(true);
    } else {
      setPaused((p) => !p);
    }
    lastTapRef.current = now;
  };

  const handleShare = () => {
    onOpenShare(item);
  };

  const sendFeedback = async (
    targetType: 'content' | 'author',
    targetId: string,
    reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author'
  ) => {
    onHidden(item.id);
    try {
      await socialApi.submitFeedFeedback({ targetType, targetId, reason });
      showToast(
        reason === 'mute_author'
          ? `Muted @${item.author?.username || 'creator'}`
          : 'Hidden from Reels',
        'We updated your preferences.',
        'default',
        {
          label: 'Undo',
          onPress: () => {
            void socialApi.deleteFeedFeedback(targetType, targetId).catch(() => undefined);
          },
        }
      );
    } catch {
      showToast('Failed', 'Could not update preference.', 'error');
    }
  };

  const sheetActions: CustomSheetAction[] = [
    {
      label: 'Share reel',
      icon: <Share2 size={16} color="#71717a" />,
      onPress: handleShare,
    },
  ];

  if (isOwn) {
    sheetActions.push({
      label: 'Delete reel',
      destructive: true,
      icon: <Trash2 size={16} color="#ef4444" />,
      onPress: () => setConfirmDeleteOpen(true),
    });
  } else {
    sheetActions.push(
      {
        label: 'Not interested',
        icon: <EyeOff size={16} color="#71717a" />,
        onPress: () => {
          void sendFeedback('content', item.id, 'not_interested');
        },
      },
      {
        label: 'Show fewer like this',
        icon: <ThumbsDown size={16} color="#71717a" />,
        onPress: () => {
          void sendFeedback('content', item.id, 'show_fewer_like_this');
        },
      },
      {
        label: `Mute @${item.author?.username || 'creator'}`,
        destructive: true,
        icon: <VolumeX size={16} color="#ef4444" />,
        onPress: () => {
          void sendFeedback('author', item.authorId, 'mute_author');
        },
      }
    );
  }

  return (
    <View style={{ height: slideHeight }} className="w-full bg-dark-surface-dim relative justify-center">
      <VideoView
        player={player}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        nativeControls={false}
      />

      {/* Soft Feathered Bottom Scrim (extends cleanly above floating tab bar) */}
      <View pointerEvents="none" className="absolute bottom-0 left-0 right-0" style={{ height: 240 + bottomInset, backgroundColor: 'rgba(9,9,11,0.06)' }} />
      <View pointerEvents="none" className="absolute bottom-0 left-0 right-0" style={{ height: 185 + bottomInset, backgroundColor: 'rgba(9,9,11,0.08)' }} />
      <View pointerEvents="none" className="absolute bottom-0 left-0 right-0" style={{ height: 130 + bottomInset, backgroundColor: 'rgba(9,9,11,0.12)' }} />
      <View pointerEvents="none" className="absolute bottom-0 left-0 right-0" style={{ height: 80 + bottomInset, backgroundColor: 'rgba(9,9,11,0.16)' }} />

      <Pressable onPress={handleVideoTap} className="absolute inset-0 items-center justify-center">
        {heartBurst ? (
          <View className="h-20 w-20 items-center justify-center rounded-full bg-dark-surface-dim/70">
            <Heart size={42} color={SHARED_COLORS.likeActive} fill={SHARED_COLORS.likeActive} />
          </View>
        ) : paused ? (
          <View className="h-16 w-16 items-center justify-center rounded-full bg-dark-surface-dim/70 border border-dark-outline-variant">
            <Play size={28} color={PALETTES.dark.onSurface} fill={PALETTES.dark.onSurface} />
          </View>
        ) : null}
      </Pressable>

      {/* Right Action Rail */}
      <View
        style={{ bottom: bottomInset + 22 }}
        className="absolute right-3.5 items-center gap-3"
      >
        <Pressable onPress={() => triggerLike(false)} className="items-center gap-1">
          <View className="w-11 h-11 rounded-full bg-dark-surface-dim/70 items-center justify-center">
            <Heart
              size={22}
              color={liked ? SHARED_COLORS.likeActive : PALETTES.dark.onSurface}
              fill={liked ? SHARED_COLORS.likeActive : 'transparent'}
            />
          </View>
          <Text
            style={{ textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }}
            className="font-mono text-xs font-medium text-dark-on-surface"
          >
            {likeCount}
          </Text>
        </Pressable>

        <Pressable onPress={() => onOpenComments(item)} className="items-center gap-1">
          <View className="w-11 h-11 rounded-full bg-dark-surface-dim/70 items-center justify-center">
            <MessageCircle size={22} color={PALETTES.dark.onSurface} />
          </View>
          <Text
            style={{ textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }}
            className="font-mono text-xs font-medium text-dark-on-surface"
          >
            {item.commentCount}
          </Text>
        </Pressable>

        <Pressable onPress={handleShare} className="items-center gap-1">
          <View className="w-11 h-11 rounded-full bg-dark-surface-dim/70 items-center justify-center">
            <Share2 size={21} color={PALETTES.dark.onSurface} />
          </View>
          {item.shareCount ? (
            <Text
              style={{ textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }}
              className="font-mono text-xs font-medium text-dark-on-surface"
            >
              {item.shareCount}
            </Text>
          ) : null}
        </Pressable>

        <Pressable onPress={triggerSave} className="items-center gap-1">
          <View className="w-11 h-11 rounded-full bg-dark-surface-dim/70 items-center justify-center">
            <Bookmark
              size={22}
              color={saved ? SHARED_COLORS.infoBlue : PALETTES.dark.onSurface}
              fill={saved ? SHARED_COLORS.infoBlue : 'transparent'}
            />
          </View>
          {saveCount > 0 ? (
            <Text
              style={{ textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 }}
              className="font-mono text-xs font-medium text-dark-on-surface"
            >
              {saveCount}
            </Text>
          ) : null}
        </Pressable>

        <Pressable
          onPress={onToggleMute}
          className="w-10 h-10 rounded-full bg-dark-surface-dim/70 items-center justify-center"
        >
          {muted ? (
            <VolumeX size={18} color={PALETTES.dark.onSurface} />
          ) : (
            <Volume2 size={18} color={PALETTES.dark.onSurface} />
          )}
        </Pressable>

        <Pressable
          onPress={() => setOptionsOpen(true)}
          className="w-10 h-10 rounded-full bg-dark-surface-dim/70 items-center justify-center"
        >
          <MoreHorizontal size={18} color={PALETTES.dark.onSurface} />
        </Pressable>
      </View>

      {/* Bottom Author + Caption + Audio Pill */}
      <View
        style={{ bottom: bottomInset + 22 }}
        className="absolute left-4 right-20 gap-2.5"
      >
        <View className="flex-row items-center gap-2.5 flex-wrap">
          <Pressable
            onPress={() => onPressAuthor(item.author.userId)}
            className="flex-row items-center gap-2.5"
          >
            <View className="rounded-full border-2 border-story-unviewed p-0.5">
              <Avatar
                uri={item.author?.avatarUrl}
                name={item.author?.name || item.author?.username}
                size="sm"
              />
            </View>
            <View>
              <View className="flex-row items-center gap-1">
                <Text
                  style={{ textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 }}
                  className="text-sm font-semibold text-dark-on-surface"
                  numberOfLines={1}
                >
                  @{item.author?.username || 'creator'}
                </Text>
                {item.author?.verified ? <BadgeCheck size={14} color={SHARED_COLORS.infoBlue} /> : null}
              </View>
              <Text
                style={{ textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 }}
                className="font-mono text-[11px] text-dark-on-surface-variant"
              >
                {item.viewCount} views
              </Text>
            </View>
          </Pressable>

          {!isOwn ? (
            <Pressable
              onPress={() => onToggleFollow(item.author.userId, isFollowingAuthor)}
              className={`rounded-full px-3 py-1 ${
                isFollowingAuthor
                  ? 'bg-dark-surface-dim/70 border border-dark-outline-variant'
                  : 'bg-story-unviewed'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  isFollowingAuthor ? 'text-dark-on-surface' : 'text-dark-on-primary'
                }`}
              >
                {isFollowingAuthor ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {item.caption ? (
          <View>
            <RichText
              text={item.caption}
              numberOfLines={expandedCaption ? undefined : 2}
              className="text-sm text-dark-on-surface"
            />
            {item.caption.length > 75 ? (
              <Pressable onPress={() => setExpandedCaption((e) => !e)}>
                <Text className="text-xs font-semibold text-dark-on-surface-variant mt-0.5">
                  {expandedCaption ? 'Less' : 'More'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View className="flex-row items-center gap-2 px-3 py-1.5 rounded-full bg-dark-surface-dim/70 self-start max-w-full">
          <Music size={13} color={SHARED_COLORS.storyUnviewed} />
          <Text className="font-mono text-xs text-dark-on-surface shrink" numberOfLines={1}>
            {item.author?.name || `@${item.author?.username || 'creator'}`} — Original Audio
          </Text>
        </View>
      </View>

      <ActionSheetModal
        visible={optionsOpen}
        title="Reel options"
        subtitle={`@${item.author?.username || 'creator'}`}
        actions={sheetActions}
        onClose={() => setOptionsOpen(false)}
      />

      <ConfirmModal
        visible={confirmDeleteOpen}
        title="Delete reel?"
        message="This reel will be permanently removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          void onDeleteReel(item.id);
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />

      {/* Interactive Bottom Progress & Seek Bar */}
      <View
        className="absolute z-20 px-0 pb-0.5"
        style={{
          bottom: bottomInset,
          left: bottomInset > 0 ? 20 : 0,
          right: bottomInset > 0 ? 20 : 0,
        }}
        onLayout={(e) => setTrackWidth(Math.max(e.nativeEvent.layout.width, 1))}
      >
        {scrubRatio !== null ? (
          <View className="self-center mb-2 rounded-full bg-black/75 border border-white/15 px-3 py-1">
            <Text className="text-xs font-semibold text-white">
              {formatReelTime(scrubRatio * effectiveDuration)} / {formatReelTime(effectiveDuration)}
            </Text>
          </View>
        ) : null}

        <View
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(evt) => {
            const r = ratioFromTouch(evt);
            setScrubRatio(r);
          }}
          onResponderMove={(evt) => {
            const r = ratioFromTouch(evt);
            setScrubRatio(r);
            try {
              player.currentTime = r * effectiveDuration;
            } catch {
              // Ignore during buffer
            }
          }}
          onResponderRelease={handleScrubRelease}
          onResponderTerminate={handleScrubRelease}
          className="h-7 justify-end"
        >
          <View
            className={`w-full bg-white/25 overflow-visible justify-center ${
              scrubRatio !== null ? 'h-1.5' : 'h-[3px]'
            }`}
          >
            <View
              style={{ width: `${Math.round(progressRatio * 1000) / 10}%` }}
              className="h-full bg-white relative justify-center"
            >
              {scrubRatio !== null ? (
                <View className="absolute -right-1.5 w-3.5 h-3.5 rounded-full bg-white shadow" />
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export interface ReelsViewerProps {
  mode: 'tab' | 'detail';
  initialReelId?: string | null;
  initialUserId?: string | null;
}

export function ReelsViewer({ mode, initialReelId, initialUserId }: ReelsViewerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const [appActive, setAppActive] = React.useState(AppState.currentState === 'active');
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);
  const screenFocused = isFocused && appActive;

  const [tab, setTab] = React.useState<ReelsTab>('for_you');
  const [pinnedReelId, setPinnedReelId] = React.useState<string | null>(initialReelId ?? null);
  const [pinnedUserId, setPinnedUserId] = React.useState<string | null>(initialUserId ?? null);
  const [listKey, setListKey] = React.useState<string>(
    initialReelId ? `pinned-${initialReelId}` : 'feed-for_you'
  );
  const listRef = React.useRef<FlatList<ReelItem> | null>(null);

  const [slideHeight, setSlideHeight] = React.useState(WINDOW_HEIGHT - 70);
  const [activeId, setActiveId] = React.useState<string | null>(initialReelId ?? null);
  const [muted, setMuted] = React.useState(false);
  const [commentsReel, setCommentsReel] = React.useState<ReelItem | null>(null);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [hiddenIds, setHiddenIds] = React.useState<Set<string>>(new Set());
  const [followingOverrides, setFollowingOverrides] = React.useState<Map<string, boolean>>(
    new Map()
  );

  // Sync if props change (e.g., reused route with a new reelId)
  React.useEffect(() => {
    if (!initialReelId) return;
    setPinnedReelId(initialReelId);
    setPinnedUserId(initialUserId ?? null);
    setListKey(`pinned-${initialReelId}`);
    setActiveId(initialReelId);
    setHiddenIds((prev) => {
      if (!prev.has(initialReelId)) return prev;
      const next = new Set(prev);
      next.delete(initialReelId);
      return next;
    });
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    });
  }, [initialReelId, initialUserId]);

  // Upload Reel Modal state
  const [uploadModalOpen, setUploadModalOpen] = React.useState(false);
  const [pickedAsset, setPickedAsset] = React.useState<ImagePicker.ImagePickerAsset | null>(null);
  const [caption, setCaption] = React.useState('');
  const [uploading, setUploading] = React.useState(false);

  const followingFeed = useInfiniteQuery({
    queryKey: ['reels-feed'],
    queryFn: ({ pageParam }) => reelsApi.getFeedReels(pageParam as string | undefined, 10),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const forYouFeed = useQuery({
    queryKey: ['reels-for-you'],
    queryFn: async () => {
      try {
        const rec = await socialApi.getRecommendedReels(undefined, 25);
        const items = (rec.data || [])
          .map((entry) => ({
            ...(entry.content as unknown as ReelItem),
            reasonLabel: entry.reasonLabel ?? (entry.content as unknown as ReelItem).reasonLabel,
          }))
          .filter((item) => Boolean(item?.id));
        if (items.length > 0) return items;
      } catch {
        // Fallback to trending reels if recommendation-service is unavailable
      }
      const res = await exploreApi.getTrending({ type: 'reels', period: '7d', limit: 25 });
      return (res.items || []) as ReelItem[];
    },
  });

  const pinnedUserReelsQuery = useQuery({
    queryKey: ['user-reels', pinnedUserId],
    queryFn: () => reelsApi.getUserReels(pinnedUserId!, 20),
    enabled: Boolean(pinnedUserId),
  });

  const cachedPinnedReel = React.useMemo(() => {
    if (!pinnedReelId) return undefined;
    const userReels = pinnedUserId
      ? queryClient.getQueryData<ReelsFeedResponse>(['user-reels', pinnedUserId])?.items
      : undefined;
    const forYouReels = queryClient.getQueryData<ReelItem[]>(['reels-for-you']);
    const followingPages = queryClient
      .getQueryData<{ pages: ReelsFeedResponse[] }>(['reels-feed'])
      ?.pages.flatMap((p) => p.items || []);
    return findReelInLists(pinnedReelId, userReels, forYouReels, followingPages);
  }, [pinnedReelId, pinnedUserId, queryClient, pinnedUserReelsQuery.data]);

  const pinnedReelQuery = useQuery({
    queryKey: ['reel', pinnedReelId],
    queryFn: () => reelsApi.getReelById(pinnedReelId!),
    enabled: Boolean(pinnedReelId),
    initialData: cachedPinnedReel,
  });

  const targetReel = pinnedReelQuery.data ?? cachedPinnedReel ?? null;
  const waitingForPinnedReel = Boolean(
    pinnedReelId && !targetReel && pinnedReelQuery.isLoading
  );
  const pinnedUnavailable = Boolean(
    mode === 'detail' && pinnedReelId && !targetReel && !pinnedReelQuery.isLoading && pinnedReelQuery.isError
  );

  const reels = React.useMemo(() => {
    const followingItems = (followingFeed.data?.pages || []).flatMap((p) => p.items || []);
    const feedItems =
      tab === 'for_you'
        ? forYouFeed.data && forYouFeed.data.length > 0
          ? forYouFeed.data
          : followingItems
        : followingItems;
    if (pinnedReelId) {
      return mergeReelsWithTarget({
        targetReel,
        userReels: pinnedUserReelsQuery.data?.items,
        feedReels: feedItems,
        hiddenIds,
      });
    }
    return feedItems.filter((r) => !hiddenIds.has(r.id));
  }, [
    tab,
    forYouFeed.data,
    followingFeed.data,
    hiddenIds,
    pinnedReelId,
    targetReel,
    pinnedUserReelsQuery.data,
  ]);

  React.useEffect(() => {
    if (waitingForPinnedReel) return;
    if (reels.length > 0 && (!activeId || !reels.some((r) => r.id === activeId))) {
      setActiveId(reels[0].id);
    }
  }, [activeId, reels, waitingForPinnedReel]);

  // Track watch_time / completion_rate / skip_fast for Reels ML when switching active reel
  const activeTrackRef = React.useRef<{ reel: ReelItem; startedAtMs: number } | null>(null);
  React.useEffect(() => {
    const prev = activeTrackRef.current;
    if (prev && prev.reel.id !== activeId) {
      const elapsedSec = (Date.now() - prev.startedAtMs) / 1000;
      const durSec = prev.reel.duration || 15;
      if (elapsedSec >= 0.4) {
        void socialApi.recordReelEvent({
          reelId: prev.reel.id,
          authorId: prev.reel.authorId,
          hashtags: (prev.reel as unknown as { hashtags?: string[] }).hashtags,
          watchTimeSec: Number(Math.min(elapsedSec, durSec * 2).toFixed(2)),
          durationSec: durSec,
          loops: elapsedSec >= durSec * 1.1 ? Math.floor(elapsedSec / durSec) : 0,
          source: tab === 'for_you' ? 'reels_for_you' : 'reels_following',
        });
      }
    }
    const nextReel = reels.find((r) => r.id === activeId);
    activeTrackRef.current = nextReel ? { reel: nextReel, startedAtMs: Date.now() } : null;
  }, [activeId, reels, tab]);

  React.useEffect(() => {
    return () => {
      const prev = activeTrackRef.current;
      if (!prev) return;
      const elapsedSec = (Date.now() - prev.startedAtMs) / 1000;
      const durSec = prev.reel.duration || 15;
      if (elapsedSec >= 0.4) {
        void socialApi.recordReelEvent({
          reelId: prev.reel.id,
          authorId: prev.reel.authorId,
          hashtags: (prev.reel as unknown as { hashtags?: string[] }).hashtags,
          watchTimeSec: Number(Math.min(elapsedSec, durSec * 2).toFixed(2)),
          durationSec: durSec,
          loops: elapsedSec >= durSec * 1.1 ? Math.floor(elapsedSec / durSec) : 0,
          source: tab === 'for_you' ? 'reels_for_you' : 'reels_following',
        });
      }
    };
  }, [tab]);

  const onViewableItemsChanged = React.useRef(
    ({ viewableItems }: { viewableItems: Array<{ item?: ReelItem }> }) => {
      if (viewableItems[0]?.item?.id) {
        setActiveId(viewableItems[0].item.id);
      }
    }
  ).current;

  const handleToggleFollow = async (authorId: string, currentlyFollowing: boolean) => {
    const next = !currentlyFollowing;
    setFollowingOverrides((prev) => new Map(prev).set(authorId, next));
    try {
      if (currentlyFollowing) await socialApi.unfollowUser(authorId);
      else await socialApi.followUser(authorId, 'reel');
    } catch {
      setFollowingOverrides((prev) => new Map(prev).set(authorId, currentlyFollowing));
      showToast('Failed', 'Could not update follow state.', 'error');
    }
  };

  const handlePickVideo = async () => {
    const pick = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.85,
    });
    if (!pick.canceled && pick.assets[0]) {
      setPickedAsset(pick.assets[0]);
    }
  };

  const handlePublishReel = async () => {
    if (!pickedAsset) return;
    setUploading(true);
    try {
      const created = await reelsApi.publishReelAsset(
        {
          uri: pickedAsset.uri,
          name: pickedAsset.fileName,
          mimeType: pickedAsset.mimeType || 'video/mp4',
          fileSize: pickedAsset.fileSize,
        },
        pickedAsset.duration ? pickedAsset.duration / 1000 : 15,
        caption.trim() || null
      );
      setUploadModalOpen(false);
      setPickedAsset(null);
      setCaption('');
      queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
      queryClient.invalidateQueries({ queryKey: ['reels-for-you'] });
      queryClient.invalidateQueries({ queryKey: ['user-reels'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setPinnedReelId(created.id);
      setPinnedUserId(created.authorId);
      setListKey(`pinned-${created.id}-${Date.now()}`);
      setActiveId(created.id);
      showToast('Reel published', 'Your Reel is now live.', 'success');
    } catch (err) {
      showToast('Upload failed', (err as Error).message || 'Could not publish Reel.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const isLoading =
    waitingForPinnedReel ||
    (!pinnedReelId &&
      (tab === 'for_you'
        ? forYouFeed.isLoading && followingFeed.isLoading
        : followingFeed.isLoading));

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/reels' as never);
    }
  };

  // Match the floating pill tab bar in (tabs)/_layout.tsx:
  // bottom = max(12, insets.bottom + 4), height = 62 (+12 breathing room)
  const bottomInset =
    mode === 'tab' ? Math.max(12, insets.bottom + 4) + 62 + 12 : 0;

  return (
    <View
      className="flex-1 bg-black"
      style={{ paddingBottom: mode === 'detail' ? insets.bottom : 0 }}
    >
      <View
        className="flex-1 relative"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 200) setSlideHeight(h);
        }}
      >
        {/* Top Overlay Header */}
        <View
          style={{ top: Math.max(insets.top + 8, 44) }}
          className="absolute left-4 right-4 z-20 flex-row items-center justify-between gap-2"
        >
        {mode === 'detail' ? (
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleBack}
              accessibilityLabel="Go back"
              className="w-10 h-10 rounded-full bg-dark-surface-dim/70 items-center justify-center"
            >
              <ArrowLeft size={18} color={PALETTES.dark.onSurface} />
            </Pressable>
            <View className="px-3 py-1.5 rounded-full bg-dark-surface-dim/70">
              <Text className="text-xs font-semibold text-dark-on-surface">Reel Detail</Text>
            </View>
          </View>
        ) : (
          <View className="flex-row items-center rounded-full bg-dark-surface-dim/70 p-0.5">
            {(
              [
                { key: 'for_you', label: 'For you' },
                { key: 'following', label: 'Following' },
              ] as const
            ).map(({ key, label }) => {
              const active = !pinnedReelId && tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setTab(key);
                    setPinnedReelId(null);
                    setPinnedUserId(null);
                    setListKey(`feed-${key}`);
                    setActiveId(null);
                    requestAnimationFrame(() => {
                      listRef.current?.scrollToOffset({ offset: 0, animated: false });
                    });
                  }}
                  className={`px-3.5 py-1.5 rounded-full ${active ? 'bg-dark-primary' : ''}`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-dark-on-primary' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable
          onPress={() => setUploadModalOpen(true)}
          className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-full bg-dark-surface-dim/70"
        >
          <Plus size={16} color={PALETTES.dark.onSurface} />
          <Text className="text-xs font-semibold text-dark-on-surface">Create</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#ffffff" />
        </View>
      ) : pinnedUnavailable ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Film size={32} color="#a1a1aa" />
          <Text className="text-base font-semibold text-white">Reel unavailable</Text>
          <Text className="text-xs text-zinc-400 text-center">
            This reel may have been deleted or you do not have permission to view it.
          </Text>
          <Button size="sm" variant="secondary" title="Go back" onPress={handleBack} />
        </View>
      ) : reels.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Film size={32} color="#a1a1aa" />
          <Text className="text-base font-semibold text-white">No reels yet</Text>
          <Text className="text-xs text-zinc-400 text-center">
            {tab === 'following'
              ? 'Follow creators or switch to For you to discover Reels.'
              : 'Tap Create in the top right to upload your first Reel.'}
          </Text>
          {tab === 'following' && mode === 'tab' ? (
            <Button
              size="sm"
              variant="secondary"
              title="Browse For you"
              onPress={() => setTab('for_you')}
            />
          ) : null}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          key={listKey}
          data={reels}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={slideHeight}
          getItemLayout={(_data, index) => ({
            length: slideHeight,
            offset: slideHeight * index,
            index,
          })}
          decelerationRate="fast"
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          removeClippedSubviews={Platform.OS === 'android'}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onEndReached={() => {
            if (tab === 'following' && followingFeed.hasNextPage && !followingFeed.isFetchingNextPage) {
              void followingFeed.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => {
            const isFollowing =
              followingOverrides.get(item.author.userId) ?? Boolean(item.author?.isFollowing);
            return (
              <ReelSlide
                item={item}
                isActive={activeId === item.id}
                screenFocused={screenFocused}
                muted={muted}
                slideHeight={slideHeight}
                bottomInset={bottomInset}
                isOwn={item.authorId === profile?.userId}
                isFollowingAuthor={isFollowing}
                onToggleMute={() => setMuted((m) => !m)}
                onToggleFollow={(uid, curr) => {
                  void handleToggleFollow(uid, curr);
                }}
                onPressAuthor={(uid) => router.push(`/users/${uid}` as never)}
                onToggleLike={async (r) => {
                  try {
                    if (r.likedByMe) await reelsApi.unlikeReel(r.id);
                    else await reelsApi.likeReel(r.id);
                  } catch {
                    // Ignore transient errors
                  }
                }}
                onToggleSave={async (r) => {
                  try {
                    if (r.savedByViewer) await reelsApi.unsaveReel(r.id);
                    else await reelsApi.saveReel(r.id);
                  } catch {
                    // Ignore transient errors
                  }
                }}
                onOpenComments={setCommentsReel}
                onOpenShare={(r) =>
                  setShareTarget({
                    kind: 'reel',
                    id: r.id,
                    authorUsername: r.author?.username,
                    authorName: r.author?.name,
                    previewText: r.caption,
                    thumbnailUrl: r.thumbnailUrl,
                  })
                }
                onDeleteReel={async (reelId) => {
                  await reelsApi.deleteReel(reelId);
                  setHiddenIds((prev) => new Set(prev).add(reelId));
                  queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
                  queryClient.invalidateQueries({ queryKey: ['reels-for-you'] });
                  queryClient.invalidateQueries({ queryKey: ['user-reels'] });
                  queryClient.invalidateQueries({ queryKey: ['profile'] });
                  showToast('Reel deleted', undefined, 'success');
                  if (mode === 'detail' && pinnedReelId === reelId) {
                    handleBack();
                  } else if (pinnedReelId === reelId) {
                    setPinnedReelId(null);
                  }
                }}
                onHidden={(reelId) => {
                  setHiddenIds((prev) => new Set(prev).add(reelId));
                }}
              />
            );
          }}
        />
      )}

      {/* Comments Sheet reusing unified CommentsModal */}
      <CommentsModal
        visible={Boolean(commentsReel)}
        post={commentsReel ? reelToCommentPost(commentsReel) : null}
        onClose={() => setCommentsReel(null)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />

      {/* Upload Reel Modal */}
      <Modal
        visible={uploadModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!uploading) setUploadModalOpen(false);
        }}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/70">
          <View className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Upload Reel
              </Text>
              <Pressable
                disabled={uploading}
                onPress={() => setUploadModalOpen(false)}
                className="p-1"
              >
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                void handlePickVideo();
              }}
              className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 p-4 items-center gap-1.5 mb-4"
            >
              <Film size={22} color="#3b82f6" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {pickedAsset ? pickedAsset.fileName || 'Video selected' : 'Select MP4 video'}
              </Text>
              {pickedAsset?.duration ? (
                <Text className="text-xs text-zinc-500">
                  {Math.round(pickedAsset.duration / 1000)}s duration
                </Text>
              ) : (
                <Text className="text-xs text-zinc-500">Tap to choose from gallery</Text>
              )}
            </Pressable>

            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Write a caption with #hashtags or @mentions..."
              placeholderTextColor="#71717a"
              multiline
              maxLength={300}
              className="min-h-[88px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
            />

            <Button
              title={uploading ? 'Publishing Reel...' : 'Publish Reel'}
              loading={uploading}
              disabled={!pickedAsset || uploading}
              onPress={() => {
                void handlePublishReel();
              }}
            />
          </View>
        </KeyboardShiftView>
      </Modal>
      </View>
    </View>
  );
}
