import * as React from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Heart,
  MessageCircle,
  Plus,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { reelsApi } from '@/lib/reels-api';
import type { ReelItem } from '@/types';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

function ReelSlide({
  item,
  isActive,
  muted,
  slideHeight,
  onToggleMute,
  onToggleLike,
  onToggleSave,
  onOpenComments,
}: {
  item: ReelItem;
  isActive: boolean;
  muted: boolean;
  slideHeight: number;
  onToggleMute: () => void;
  onToggleLike: (reel: ReelItem) => void;
  onToggleSave: (reel: ReelItem) => void;
  onOpenComments: (reel: ReelItem) => void;
}) {
  const [paused, setPaused] = React.useState(false);

  const player = useVideoPlayer(item.videoUrl, (p) => {
    p.loop = true;
    p.muted = muted;
  });

  React.useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  React.useEffect(() => {
    if (isActive && !paused) {
      player.play();
    } else {
      player.pause();
    }
  }, [player, isActive, paused]);

  React.useEffect(() => {
    if (isActive) {
      setPaused(false);
      reelsApi.recordView(item.id).catch(() => undefined);
    }
  }, [isActive, item.id]);

  return (
    <View style={{ height: slideHeight }} className="w-full bg-black relative justify-center">
      <VideoView
        player={player}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        nativeControls={false}
      />

      <Pressable
        onPress={() => setPaused((p) => !p)}
        className="absolute inset-0"
      />

      {/* Right Action Rail */}
      <View className="absolute right-4 bottom-12 items-center gap-5">
        <Pressable onPress={() => onToggleLike(item)} className="items-center gap-1">
          <Heart
            size={28}
            color={item.likedByMe ? '#ef4444' : '#ffffff'}
            fill={item.likedByMe ? '#ef4444' : 'transparent'}
          />
          <Text className="text-xs font-semibold text-white">{item.likeCount}</Text>
        </Pressable>

        <Pressable onPress={() => onOpenComments(item)} className="items-center gap-1">
          <MessageCircle size={27} color="#ffffff" />
          <Text className="text-xs font-semibold text-white">{item.commentCount}</Text>
        </Pressable>

        <Pressable onPress={() => onToggleSave(item)} className="items-center gap-1">
          <Bookmark
            size={26}
            color="#ffffff"
            fill={item.savedByViewer ? '#ffffff' : 'transparent'}
          />
        </Pressable>

        <Pressable
          onPress={onToggleMute}
          className="w-10 h-10 rounded-full bg-black/50 items-center justify-center"
        >
          {muted ? (
            <VolumeX size={20} color="#ffffff" />
          ) : (
            <Volume2 size={20} color="#ffffff" />
          )}
        </Pressable>
      </View>

      {/* Bottom Author + Caption */}
      <View className="absolute left-4 right-20 bottom-10 gap-2">
        <View className="flex-row items-center gap-2.5">
          <Avatar
            uri={item.author?.avatarUrl}
            name={item.author?.name || item.author?.username}
            size="sm"
          />
          <Text className="text-sm font-bold text-white">
            @{item.author?.username || 'creator'}
          </Text>
        </View>
        {item.caption && (
          <Text className="text-sm text-white/95" numberOfLines={3}>
            {item.caption}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function ReelsTabScreen() {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [muted, setMuted] = React.useState(false);
  const [commentsReel, setCommentsReel] = React.useState<ReelItem | null>(null);
  const [commentBody, setCommentBody] = React.useState('');
  const [uploading, setUploading] = React.useState(false);

  const slideHeight = SCREEN_HEIGHT - 60;

  const reelsQuery = useInfiniteQuery({
    queryKey: ['reels-feed'],
    queryFn: ({ pageParam }) =>
      reelsApi.getFeedReels(pageParam as string | undefined, 10),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const reels = React.useMemo(
    () => (reelsQuery.data?.pages || []).flatMap((p) => p.items || []),
    [reelsQuery.data]
  );

  React.useEffect(() => {
    if (!activeId && reels.length > 0) {
      setActiveId(reels[0].id);
    }
  }, [activeId, reels]);

  const reelCommentsQuery = useQuery({
    queryKey: ['reel-comments', commentsReel?.id],
    queryFn: () => reelsApi.getComments(commentsReel!.id, 30),
    enabled: Boolean(commentsReel?.id),
  });

  const onViewableItemsChanged = React.useRef(
    ({ viewableItems }: { viewableItems: Array<{ item?: ReelItem }> }) => {
      if (viewableItems[0]?.item?.id) {
        setActiveId(viewableItems[0].item.id);
      }
    }
  ).current;

  const handleUploadReel = async () => {
    const pick = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.85,
    });
    if (pick.canceled || !pick.assets[0]) return;
    const asset = pick.assets[0];
    setUploading(true);
    try {
      await reelsApi.publishReelAsset(
        {
          uri: asset.uri,
          name: asset.fileName,
          mimeType: asset.mimeType || 'video/mp4',
          fileSize: asset.fileSize,
        },
        asset.duration ? asset.duration / 1000 : 15
      );
      queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
    } catch {
      // Silent fallback
    } finally {
      setUploading(false);
    }
  };

  return (
    <View className="flex-1 bg-black">
      {/* Top Overlay Header */}
      <View className="absolute top-12 left-4 right-4 z-20 flex-row items-center justify-between">
        <Text className="text-lg font-bold text-white">Reels</Text>
        <Pressable
          onPress={handleUploadReel}
          disabled={uploading}
          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/20"
        >
          {uploading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Plus size={16} color="#ffffff" />
          )}
          <Text className="text-xs font-semibold text-white">
            {uploading ? 'Uploading...' : 'Create'}
          </Text>
        </Pressable>
      </View>

      {reelsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#ffffff" />
        </View>
      ) : reels.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6 gap-2">
          <Text className="text-base font-semibold text-white">No reels yet</Text>
          <Text className="text-xs text-zinc-400 text-center">
            Tap Create in the top right to share the first short video.
          </Text>
        </View>
      ) : (
        <FlatList
          data={reels}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={slideHeight}
          decelerationRate="fast"
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onEndReached={() => {
            if (reelsQuery.hasNextPage && !reelsQuery.isFetchingNextPage) {
              reelsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <ReelSlide
              item={item}
              isActive={activeId === item.id}
              muted={muted}
              slideHeight={slideHeight}
              onToggleMute={() => setMuted((m) => !m)}
              onToggleLike={async (r) => {
                if (r.likedByMe) await reelsApi.unlikeReel(r.id);
                else await reelsApi.likeReel(r.id);
                queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
              }}
              onToggleSave={async (r) => {
                if (r.savedByViewer) await reelsApi.unsaveReel(r.id);
                else await reelsApi.saveReel(r.id);
                queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
              }}
              onOpenComments={setCommentsReel}
            />
          )}
        />
      )}

      {/* Reel Comments Drawer */}
      <Modal
        visible={Boolean(commentsReel)}
        animationType="slide"
        onRequestClose={() => setCommentsReel(null)}
      >
        <View className="flex-1 bg-zinc-50 dark:bg-zinc-950">
          <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between bg-white dark:bg-zinc-950">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Reel Comments ({commentsReel?.commentCount ?? 0})
            </Text>
            <Pressable onPress={() => setCommentsReel(null)} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <FlatList
            data={reelCommentsQuery.data || []}
            keyExtractor={(c) => c.id}
            contentContainerClassName="p-4 gap-3"
            ListEmptyComponent={
              <Text className="text-center text-sm text-zinc-500 py-10">
                No comments yet.
              </Text>
            }
            renderItem={({ item }) => (
              <View className="flex-row gap-2.5">
                <Avatar
                  uri={item.author?.avatarUrl}
                  name={item.author?.name || item.author?.username}
                  size="sm"
                />
                <View className="flex-1">
                  <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    @{item.author?.username}
                  </Text>
                  <Text className="text-sm text-zinc-800 dark:text-zinc-200 mt-0.5">
                    {item.body}
                  </Text>
                </View>
              </View>
            )}
          />

          <View className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 pb-8 flex-row items-center gap-2">
            <TextInput
              value={commentBody}
              onChangeText={setCommentBody}
              placeholder="Add a comment..."
              placeholderTextColor="#71717a"
              className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <Pressable
              disabled={!commentBody.trim() || !commentsReel}
              onPress={async () => {
                if (!commentsReel || !commentBody.trim()) return;
                await reelsApi.createComment(commentsReel.id, commentBody.trim());
                setCommentBody('');
                queryClient.invalidateQueries({ queryKey: ['reel-comments', commentsReel.id] });
                queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
              }}
              className="w-10 h-10 rounded-full bg-zinc-900 dark:bg-zinc-100 items-center justify-center"
            >
              <Send size={16} color="#71717a" />
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
