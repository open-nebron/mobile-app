import * as React from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, ExternalLink, Link2, ShieldCheck, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  buildZenuxsConnectUrl,
  connectionsApi,
  formatSocialCount,
  SOCIAL_PROVIDER_META,
} from '@/lib/connections-api';
import { useAppTheme } from '@/lib/theme';
import type { ConnectedSocialAccount, SocialConnectionProvider } from '@/types';

const PROVIDERS: SocialConnectionProvider[] = ['youtube', 'github', 'x', 'linkedin', 'facebook'];
const RETURN_URL = 'nebron://settings/connections';

export default function ConnectionsSettingsScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [connecting, setConnecting] = React.useState<SocialConnectionProvider | null>(null);

  const { data: connections = [], isLoading } = useQuery<ConnectedSocialAccount[]>({
    queryKey: ['my-connections'],
    queryFn: () => connectionsApi.listMine(),
    staleTime: 30_000,
  });

  const verifyMutation = useMutation({
    mutationFn: (proof: string) => connectionsApi.verifyProof(proof),
    onSuccess: (res) => {
      queryClient.setQueryData(['my-connections'], res.connections);
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast(
        `${SOCIAL_PROVIDER_META[res.connection.provider].label} connected`,
        `Verified @${res.connection.username.replace(/^@/, '')} on your profile.`,
        'success'
      );
    },
    onError: (err: unknown) => {
      showToast(
        'Verification failed',
        err instanceof Error ? err.message : 'Invalid signature.',
        'error'
      );
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (provider: SocialConnectionProvider) => connectionsApi.disconnect(provider),
    onSuccess: (res, provider) => {
      queryClient.setQueryData(['my-connections'], res.connections);
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast(`${SOCIAL_PROVIDER_META[provider].label} disconnected`, undefined, 'default');
    },
    onError: () => {
      showToast('Failed', 'Could not disconnect account.', 'error');
    },
  });

  const handleConnect = async (provider: SocialConnectionProvider) => {
    setConnecting(provider);
    try {
      const authUrl = buildZenuxsConnectUrl(provider, RETURN_URL);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, RETURN_URL);
      if (result.type === 'success' && result.url) {
        const parsed = new URL(result.url);
        const proof = parsed.searchParams.get('proof');
        const errParam = parsed.searchParams.get('error');
        if (errParam) {
          showToast('Connection canceled', errParam, 'error');
          return;
        }
        if (proof) {
          await verifyMutation.mutateAsync(proof);
        } else {
          showToast('Missing proof', 'Zenuxs Auth did not return a signed proof.', 'error');
        }
      }
    } catch (err: unknown) {
      showToast(
        'Could not connect',
        err instanceof Error ? err.message : 'Try again.',
        'error'
      );
    } finally {
      setConnecting(null);
    }
  };

  const map = new Map(connections.map((c) => [c.provider, c]));

  return (
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
            Connections
          </Text>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Verified social badges for your profile
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40, gap: 12 }}>
        <View className="flex-row items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
          <ShieldCheck size={18} color="#34d399" />
          <Text className="flex-1 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-4">
            Each connection is cryptographically verified (RS256) using Zenuxs Auth JWKS. No access tokens are stored on your profile.
          </Text>
        </View>

        {isLoading ? (
          <View className="py-10 items-center">
            <ActivityIndicator />
          </View>
        ) : (
          PROVIDERS.map((provider) => {
            const meta = SOCIAL_PROVIDER_META[provider];
            const acc = map.get(provider);
            const count = formatSocialCount(acc?.count);
            const busy = connecting === provider || verifyMutation.isPending;

            return (
              <View
                key={provider}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex-row items-center justify-between gap-3"
              >
                <View className="flex-row items-center gap-3 flex-1 min-w-0">
                  <View
                    style={{ backgroundColor: `${meta.accent}22` }}
                    className="w-10 h-10 rounded-xl items-center justify-center shrink-0"
                  >
                    <Link2 size={18} color={meta.accent} />
                  </View>
                  <View className="flex-1 min-w-0">
                    <View className="flex-row items-center gap-1.5">
                      <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {meta.label}
                      </Text>
                      {acc ? <BadgeCheck size={14} color={shared.infoBlue} /> : null}
                    </View>
                    {acc ? (
                      <View className="flex-row items-center gap-1.5 mt-0.5 flex-wrap">
                        <Text className="text-xs font-medium text-zinc-700 dark:text-zinc-300" numberOfLines={1}>
                          @{acc.username.replace(/^@/, '')}
                        </Text>
                        {count ? (
                          <Text className="text-[11px] font-mono text-zinc-500">
                            · {count} {meta.countLabel}
                          </Text>
                        ) : null}
                        {acc.profileUrl ? (
                          <Pressable onPress={() => void Linking.openURL(acc.profileUrl!)}>
                            <ExternalLink size={12} color="#38bdf8" />
                          </Pressable>
                        ) : null}
                      </View>
                    ) : (
                      <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={2}>
                        {meta.description}
                      </Text>
                    )}
                  </View>
                </View>

                <View className="flex-row items-center gap-1.5">
                  {acc ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        title={busy ? '...' : 'Refresh'}
                        disabled={busy}
                        onPress={() => void handleConnect(provider)}
                      />
                      <Pressable
                        onPress={() => disconnectMutation.mutate(provider)}
                        disabled={disconnectMutation.isPending}
                        className="p-2 rounded-lg"
                      >
                        <Trash2 size={16} color="#ef4444" />
                      </Pressable>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      title={busy ? '...' : 'Connect'}
                      disabled={busy}
                      onPress={() => void handleConnect(provider)}
                    />
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}
