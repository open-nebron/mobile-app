import { Platform, Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { Badge, Card } from '@/components/ui/Card';
import { getDefaultServerConfig, resolveServiceUrl } from '@/lib/server-config';

export default function IndexScreen() {
  const serverConfig = getDefaultServerConfig(Platform.OS);

  return (
    <Screen className="px-5 py-8 justify-between">
      <View className="gap-6">
        <View className="flex-row items-center gap-3">
          <View className="w-10 h-10 rounded-xl bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
            <Text className="text-lg font-bold text-white dark:text-zinc-950">N</Text>
          </View>
          <View>
            <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              Nebron Mobile
            </Text>
            <Text className="text-xs text-zinc-500">
              React Native + Expo Router + NativeWind
            </Text>
          </View>
        </View>

        <Card className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              API Routing Mode
            </Text>
            <Badge
              label={serverConfig.mode === 'gateway' ? 'Gateway' : 'Direct Ports'}
              variant="success"
            />
          </View>
          <Text className="text-xs text-zinc-500 dark:text-zinc-400">
            Auth: {resolveServiceUrl('auth', '/login', serverConfig)}
          </Text>
          <Text className="text-xs text-zinc-500 dark:text-zinc-400">
            Core: {resolveServiceUrl('core', '/me', serverConfig)}
          </Text>
        </Card>
      </View>

      <Text className="text-xs text-center text-zinc-500">
        Foundation initialized — authentication and tabs coming next.
      </Text>
    </Screen>
  );
}
