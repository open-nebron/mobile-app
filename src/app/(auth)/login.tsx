import * as React from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Server } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ServerConfigModal } from '@/components/auth/ServerConfigModal';
import { authApi } from '@/lib/auth-api';
import { ApiError } from '@/lib/api-client';
import { useServerStore } from '@/stores/server-store';

export default function LoginScreen() {
  const { config } = useServerStore();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [serverModalOpen, setServerModalOpen] = React.useState(false);

  const handleZenuxsSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await authApi.loginWithZenuxs();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to sign in with Zenuxs.';
      if (msg !== 'Sign in was cancelled.') {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerClassName="flex-grow justify-center px-6 py-10"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-8">
          <View className="items-center gap-4">
            <Image
              source={require('../../../assets/images/logo-icon.jpg')}
              className="w-20 h-20 rounded-2xl"
              resizeMode="cover"
            />
            <View className="items-center">
              <Text className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                Welcome to Nebron
              </Text>
              <Text className="text-sm text-zinc-500 mt-1 text-center">
                Sign in securely with your Zenuxs account
              </Text>
            </View>
          </View>

          <Card className="gap-4">
            {error && (
              <View className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5">
                <Text className="text-xs text-red-500">{error}</Text>
              </View>
            )}

            <Button
              title={loading ? 'Opening Zenuxs...' : 'Continue with Zenuxs'}
              loading={loading}
              onPress={handleZenuxsSignIn}
            />

            <Text className="text-xs text-zinc-500 text-center">
              Your Zenuxs name and profile photo sync automatically with Nebron.
            </Text>
          </Card>

          <View className="items-center">
            <Pressable
              onPress={() => setServerModalOpen(true)}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-800"
            >
              <Server size={13} color="#71717a" />
              <Text className="text-xs text-zinc-500">
                {config.mode === 'gateway' ? config.gatewayUrl : `${config.directHost}:4001–4006`}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <ServerConfigModal visible={serverModalOpen} onClose={() => setServerModalOpen(false)} />
    </Screen>
  );
}
