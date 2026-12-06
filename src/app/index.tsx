import { Redirect } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { useAuthStore } from '@/stores/auth-store';

export default function IndexGateScreen() {
  const status = useAuthStore((s) => s.status);

  if (status === 'authenticated') {
    return <Redirect href="/(tabs)" />;
  }

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Screen className="items-center justify-center gap-3">
      <View className="w-12 h-12 rounded-2xl bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
        <Text className="text-xl font-bold text-white dark:text-zinc-950">N</Text>
      </View>
      <ActivityIndicator size="small" color="#71717a" />
    </Screen>
  );
}
