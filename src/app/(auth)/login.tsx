import * as React from 'react';
import { Link } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Eye, EyeOff, Server } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ServerConfigModal } from '@/components/auth/ServerConfigModal';
import { authApi } from '@/lib/auth-api';
import { ApiError } from '@/lib/api-client';
import { isValidEmail, suggestEmailCorrection } from '@/lib/email-typo';
import { useServerStore } from '@/stores/server-store';

export default function LoginScreen() {
  const { config } = useServerStore();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [serverModalOpen, setServerModalOpen] = React.useState(false);

  const typoSuggestion = React.useMemo(() => suggestEmailCorrection(email), [email]);

  const handleSubmit = async () => {
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setLoading(true);
    try {
      await authApi.login(email, password);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to sign in. Check your credentials or server connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen keyboardAvoiding edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerClassName="flex-grow justify-center px-6 py-10"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-8">
          <View className="items-center gap-3">
            <View className="w-14 h-14 rounded-2xl bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
              <Text className="text-2xl font-bold text-white dark:text-zinc-950">N</Text>
            </View>
            <View className="items-center">
              <Text className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                Sign in to Nebron
              </Text>
              <Text className="text-sm text-zinc-500 mt-1">
                Social, Real-time Chat & Spaces
              </Text>
            </View>
          </View>

          <Card className="gap-4">
            {error && (
              <View className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5">
                <Text className="text-xs text-red-500">{error}</Text>
              </View>
            )}

            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />

            {typoSuggestion && (
              <Pressable
                onPress={() => setEmail(typoSuggestion)}
                className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2"
              >
                <Text className="text-xs text-amber-600 dark:text-amber-400">
                  Did you mean{' '}
                  <Text className="font-semibold underline">{typoSuggestion}</Text>? Tap to apply.
                </Text>
              </Pressable>
            )}

            <Input
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              secureTextEntry={!showPassword}
              textContentType="password"
              rightSlot={
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  className="pl-2 py-1"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff size={18} color="#71717a" />
                  ) : (
                    <Eye size={18} color="#71717a" />
                  )}
                </Pressable>
              }
            />

            <Button
              title="Sign In"
              loading={loading}
              onPress={handleSubmit}
              className="mt-1"
            />
          </Card>

          <View className="items-center gap-4">
            <View className="flex-row items-center gap-1.5">
              <Text className="text-sm text-zinc-500">New to Nebron?</Text>
              <Link href="/(auth)/register" asChild>
                <Pressable>
                  <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 underline">
                    Create account
                  </Text>
                </Pressable>
              </Link>
            </View>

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
