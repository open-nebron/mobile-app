import * as React from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { formatDistanceToNowStrict } from 'date-fns';
import { X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { storiesApi } from '@/lib/stories-api';
import type { StoryGroup } from '@/types';

function StoryVideoPlayer({ uri, onFinish }: { uri: string; onFinish: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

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
  group,
  onClose,
}: {
  group: StoryGroup | null;
  onClose: () => void;
}) {
  const [index, setIndex] = React.useState(0);

  React.useEffect(() => {
    setIndex(0);
  }, [group?.userId]);

  const story = group?.stories[index];

  React.useEffect(() => {
    if (!story) return;
    storiesApi.viewStory(story.id).catch(() => undefined);
  }, [story?.id]);

  if (!group || !story) return null;

  const handleNext = () => {
    if (index + 1 < group.stories.length) {
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1);
    }
  };

  const timeAgo = story.createdAt
    ? formatDistanceToNowStrict(new Date(story.createdAt), { addSuffix: true })
    : '';

  return (
    <Modal visible={Boolean(group)} animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black">
        {/* Media surface */}
        <View className="flex-1 items-center justify-center">
          {story.mediaType === 'video' ? (
            <StoryVideoPlayer key={story.id} uri={story.mediaUrl} onFinish={handleNext} />
          ) : (
            <Image
              source={{ uri: story.mediaUrl }}
              className="w-full h-full"
              resizeMode="contain"
            />
          )}

          {/* Tap Left / Right navigation overlays */}
          <View className="absolute inset-0 flex-row">
            <Pressable className="flex-1" onPress={handlePrev} />
            <Pressable className="flex-1" onPress={handleNext} />
          </View>
        </View>

        {/* Top Chrome */}
        <View className="absolute top-12 left-4 right-4 gap-3">
          <View className="flex-row gap-1.5">
            {group.stories.map((s, idx) => (
              <View
                key={s.id}
                className={`flex-1 h-1 rounded-full ${
                  idx <= index ? 'bg-white' : 'bg-white/30'
                }`}
              />
            ))}
          </View>

          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <Avatar
                uri={group.avatarUrl}
                name={group.name || group.username}
                size="sm"
              />
              <View>
                <Text className="text-sm font-semibold text-white">
                  {group.name || group.username}
                </Text>
                <Text className="text-[11px] text-white/70">{timeAgo}</Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              className="w-9 h-9 rounded-full bg-black/50 items-center justify-center"
            >
              <X size={20} color="#ffffff" />
            </Pressable>
          </View>
        </View>

        {/* Caption footer */}
        {story.caption && (
          <View className="absolute bottom-10 left-4 right-4 rounded-xl bg-black/60 px-4 py-3">
            <Text className="text-sm text-white text-center">{story.caption}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}
