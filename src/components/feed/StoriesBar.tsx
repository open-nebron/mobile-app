import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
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
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="px-4 py-3 gap-3.5"
      className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
    >
      <Pressable onPress={onAddStory} className="items-center w-16 gap-1.5">
        <View className="relative">
          <View className="p-0.5 rounded-full border-2 border-dashed border-zinc-300 dark:border-zinc-700">
            <Avatar uri={myAvatarUrl} name={myName || 'You'} size="lg" />
          </View>
          <View className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-zinc-900 dark:bg-zinc-100 border-2 border-white dark:border-zinc-950 items-center justify-center">
            <Plus size={12} color="#a1a1aa" />
          </View>
        </View>
        <Text className="text-[11px] text-zinc-600 dark:text-zinc-400 font-medium" numberOfLines={1}>
          Your story
        </Text>
      </Pressable>

      {groups.map((group) => (
        <Pressable
          key={group.userId}
          onPress={() => onSelectGroup(group)}
          className="items-center w-16 gap-1.5"
        >
          <View
            className={`p-0.5 rounded-full border-2 ${
              group.hasUnviewed
                ? 'border-emerald-500'
                : 'border-zinc-300 dark:border-zinc-700'
            }`}
          >
            <Avatar
              uri={group.avatarUrl}
              name={group.name || group.username}
              size="lg"
            />
          </View>
          <Text
            className="text-[11px] text-zinc-700 dark:text-zinc-300 font-medium"
            numberOfLines={1}
          >
            {group.isMine ? 'You' : group.name || group.username}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
