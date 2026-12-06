import { Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useProfile } from '@/hooks/useProfile';
import { authApi } from '@/lib/auth-api';

export default function HomeTabScreen() {
  const { data: profile } = useProfile();

  return (
    <Screen className="px-4 py-4">
      <View className="flex-row items-center justify-between mb-4">
        <View className="flex-row items-center gap-3">
          <Avatar uri={profile?.avatarUrl} name={profile?.name || profile?.username} size="md" />
          <View>
            <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Nebron</Text>
            <Text className="text-xs text-zinc-500">
              @{profile?.username || 'signed-in'}
            </Text>
          </View>
        </View>
        <Button title="Log out" size="sm" variant="outline" onPress={() => authApi.logout()} />
      </View>

      <Card className="gap-2">
        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Authenticated Session Ready
        </Text>
        <Text className="text-xs text-zinc-500">
          Feed, Stories, and Post composer will be wired in Milestone 3.
        </Text>
      </Card>
    </Screen>
  );
}
