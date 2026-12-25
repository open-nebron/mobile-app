import * as React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { authApi } from '@/lib/auth-api';

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string;
    state?: string;
    error?: string;
    error_description?: string;
  }>();
  const [error, setError] = React.useState<string | null>(null);
  const ranRef = React.useRef(false);

  React.useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    (async () => {
      try {
        const oauthErr = params.error_description || params.error;
        if (oauthErr) {
          throw new Error(String(oauthErr));
        }
        const code = typeof params.code === 'string' ? params.code : '';
        const state = typeof params.state === 'string' ? params.state : '';
        if (!code) {
          throw new Error('Missing authorization code from Zenuxs.');
        }
        await authApi.completeZenuxsOAuth(code, state);
        router.replace('/(tabs)');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete Zenuxs sign-in.');
      }
    })();
  }, [params.code, params.error, params.error_description, params.state, router]);

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <View className="flex-1 items-center justify-center px-6 gap-4">
        {!error ? (
          <>
            <ActivityIndicator size="large" />
            <Text className="text-base font-medium text-zinc-900 dark:text-zinc-100">
              Signing you in with Zenuxs...
            </Text>
          </>
        ) : (
          <>
            <Text className="text-lg font-semibold text-red-500">Sign-in failed</Text>
            <Text className="text-sm text-zinc-500 text-center">{error}</Text>
            <Button title="Back to Sign In" onPress={() => router.replace('/(auth)/login')} />
          </>
        )}
      </View>
    </Screen>
  );
}
