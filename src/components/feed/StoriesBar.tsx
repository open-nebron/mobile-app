import * as React from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { useAppTheme } from '@/lib/theme';
import type { StoryGroup } from '@/types';

export function StoriesBar({
  groups,
  myAvatarUrl,
  myName,
  onSelectGroup,
  onAddStory,
}: {
  groups: StoryGroup[];
  myAvatarUrl?: string | null;
  myName?: string | null;
  onSelectGroup: (group: StoryGroup) => void;
  onAddStory: () => void;
}) {
  const { palette } = useAppTheme();

  return (
    <View className="gap-2 pt-2 pb-1">
      <View className="flex-row items-center justify-between px-4">
        <Text className="text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Live Stories
        </Text>
        <Text className="font-mono text-xs font-medium text-light-primary dark:text-dark-primary">
          {groups.length} active
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="px-4 py-1 gap-2"
      >
        {/* Your Story Portrait Card */}
        <Pressable
          onPress={onAddStory}
          className="w-24 h-36 rounded-md overflow-hidden border-2 border-dashed border-light-primary dark:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center gap-2 p-2 active:opacity-80"
        >
          <View className="w-12 h-12 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant">
            <Avatar uri={myAvatarUrl} name={myName || 'You'} size="md" className="w-12 h-12" />
          </View>
          <View className="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary items-center justify-center">
            <Plus size={14} color={palette.onPrimary} />
          </View>
          <Text
            className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
            numberOfLines={1}
          >
            Your story
          </Text>
        </Pressable>

        {/* Portrait Story Cards */}
        {groups.map((group) => {
          const latestStory = group.stories?.[0];
          const previewUri =
            latestStory?.thumbnailUrl ||
            (latestStory?.mediaType === 'image' ? latestStory.mediaUrl : null) ||
            group.avatarUrl;
          const shortLabel = group.isMine
            ? 'You'
            : (group.name?.trim().split(/\s+/)[0] || group.username);

          return (
            <Pressable
              key={group.userId}
              onPress={() => onSelectGroup(group)}
              className="relative w-24 h-36 rounded-md overflow-hidden bg-light-surface-container dark:bg-dark-surface-container active:opacity-90"
            >
              {previewUri ? (
                <Image
                  source={{ uri: previewUri }}
                  className="absolute inset-0 w-full h-full"
                  resizeMode="cover"
                />
              ) : null}
              <View className="absolute inset-0 bg-black/35" />

              <View
                className={`absolute top-2 left-2 w-8 h-8 rounded-full p-0.5 border-2 bg-light-surface dark:bg-dark-surface ${
                  group.hasUnviewed ? 'border-story-unviewed' : 'border-story-viewed'
                }`}
              >
                <Avatar
                  uri={group.avatarUrl}
                  name={group.name || group.username}
                  size="xs"
                  className="w-full h-full"
                />
              </View>

              <View className="absolute bottom-0 left-0 right-0 px-2 py-1.5 bg-dark-surface-container-lowest/85">
                <Text
                  className={`text-xs font-semibold ${
                    group.hasUnviewed ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
                  }`}
                  numberOfLines={1}
                >
                  {shortLabel}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
