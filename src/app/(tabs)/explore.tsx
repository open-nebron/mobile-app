import { Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';

export default function ExploreTabScreen() {
  return (
    <Screen className="items-center justify-center px-6">
      <View className="items-center gap-2">
        <Text className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Explore</Text>
        <Text className="text-xs text-zinc-500 text-center">
          Trending hashtags, search, and discovery arriving in Milestone 4.
        </Text>
      </View>
    </Screen>
  );
}
