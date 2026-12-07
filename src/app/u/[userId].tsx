import * as React from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/ui/Screen';

export default function ShortUserRedirectScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();

  React.useEffect(() => {
    if (userId) {
      router.replace(`/users/${userId}` as never);
    } else {
      router.replace('/(tabs)' as never);
    }
  }, [router, userId]);

  return (
    <Screen className="items-center justify-center">
      <ActivityIndicator color="#ffffff" />
    </Screen>
  );
}
