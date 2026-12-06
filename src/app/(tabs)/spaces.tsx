import { Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';

export default function SpacesTabScreen() {
  return (
    <Screen className="items-center justify-center px-6">
      <View className="items-center gap-2">
        <Text className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Spaces</Text>
        <Text className="text-xs text-zinc-500 text-center">
          Communities, channels, and member lists arriving in Milestone 6.
        </Text>
      </View>
    </Screen>
  );
}
