import * as React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { spacesApi } from '@/lib/spaces-api';

export default function JoinByCodeScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = React.useState<string | null>(null);
  const [joining, setJoining] = React.useState(true);

  React.useEffect(() => {
    const clean = (code || '').trim();
    if (!clean) {
      setError('Invalid invite code.');
      setJoining(false);
      return;
    }
    let active = true;
    void spacesApi
      .joinViaInvite(clean)
      .then((res) => {
        if (!active) return;
        void queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
        router.replace(`/spaces/${res.space.id}` as never);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Could not join Space with this invite.');
        setJoining(false);
      });
    return () => {
      active = false;
    };
  }, [code, queryClient, router]);

  return (
    <Screen className="items-center justify-center px-6">
      {joining ? (
        <View className="items-center gap-3">
          <ActivityIndicator size="large" color="#ffffff" />
          <Text className="text-sm font-medium text-zinc-400">
            Joining Space via invite {code}...
          </Text>
        </View>
      ) : (
        <View className="items-center gap-4">
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Invite Unavailable
          </Text>
          <Text className="text-xs text-zinc-500 text-center">{error}</Text>
          <Button title="Go to Spaces" onPress={() => router.replace('/(tabs)/spaces' as never)} />
          <Pressable onPress={() => router.back()}>
            <Text className="text-xs text-zinc-400">Back</Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}
