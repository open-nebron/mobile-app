import * as React from 'react';
import { Link } from 'expo-router';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { authApi } from '@/lib/auth-api';
import { ApiError } from '@/lib/api-client';
import { resolveServiceUrl } from '@/lib/server-config';
import { useServerStore } from '@/stores/server-store';
import { isValidEmail, suggestEmailCorrection } from '@/lib/email-typo';

export default function RegisterScreen() {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [zenuxsOAuthRequired, setZenuxsOAuthRequired] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const serverConfig = useServerStore((s) => s.config);

  const typoSuggestion = React.useMemo(() => suggestEmailCorrection(email), [email]);

  const handleRegister = async () => {
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setZenuxsOAuthRequired(false);
    try {
      await authApi.register(email, password);
      await authApi.login(email, password);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_exists_on_zenuxs') {
        setZenuxsOAuthRequired(true);
        setError(null);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Registration failed. Please check your server connection.'
        );
      }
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
                Create your account
              </Text>
              <Text className="text-sm text-zinc-500 mt-1">
                Join communities and friends on Nebron
              </Text>
            </View>
          </View>

          <Card className="gap-4">
            {error && (
              <View className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5">
                <Text className="text-xs text-red-500">{error}</Text>
              </View>
            )}

            {zenuxsOAuthRequired && (
              <View className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-3 gap-2.5">
                <Text className="text-xs text-amber-700 dark:text-amber-300">
                  This email is already connected to a Zenuxs account. Please click below to verify your identity.
                </Text>
                <Button
                  title="Continue with Zenuxs"
                  onPress={() => {
                    const url = resolveServiceUrl('auth', '/zenuxs', serverConfig);
                    void Linking.openURL(url);
                  }}
                />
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
              label="Password (min. 8 characters)"
              value={password}
              onChangeText={setPassword}
              placeholder="Create a strong password"
              secureTextEntry={!showPassword}
              textContentType="newPassword"
              rightSlot={
                <Pressable onPress={() => setShowPassword((v) => !v)} className="pl-2 py-1">
                  {showPassword ? (
                    <EyeOff size={18} color="#71717a" />
                  ) : (
                    <Eye size={18} color="#71717a" />
                  )}
                </Pressable>
              }
            />

            <Input
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat password"
              secureTextEntry={!showPassword}
              textContentType="password"
            />

            <Button
              title="Create Account"
              loading={loading}
              onPress={handleRegister}
              className="mt-1"
            />
          </Card>

          <View className="flex-row items-center justify-center gap-1.5">
            <Text className="text-sm text-zinc-500">Already have an account?</Text>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 underline">
                  Sign in
                </Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
