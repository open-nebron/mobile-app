import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Lock, ShieldCheck, Smartphone } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useAuthStore } from '@/stores/auth-store';
import {
  listConnectedUserApps,
  revokeConnectedUserApp,
  type ConnectedUserApp,
} from '@/lib/bot-interactions-api';

export default function SecuritySettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = React.useState<'security' | 'apps'>('security');
  const [apps, setApps] = React.useState<ConnectedUserApp[]>([]);
  const [loadingApps, setLoadingApps] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);

  const refreshApps = React.useCallback(async () => {
    setLoadingApps(true);
    try {
      const list = await listConnectedUserApps();
      setApps(list);
    } finally {
      setLoadingApps(false);
    }
  }, []);

  React.useEffect(() => {
    if (tab === 'apps') {
      void refreshApps();
    }
  }, [tab, refreshApps]);

  const handleRevoke = async (botId: string) => {
    setRevokingId(botId);
    try {
      await revokeConnectedUserApp(botId);
      setApps((prev) => prev.filter((a) => a.botId !== botId));
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-900">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
        >
          <ArrowLeft size={18} color="#a1a1aa" />
        </Pressable>
        <View>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Security & Connected Apps
          </Text>
          <Text className="text-xs text-zinc-500">Encryption, sessions & delegated User Apps</Text>
        </View>
      </View>

      <View className="flex-row px-4 pt-3 gap-2">
        <Pressable
          onPress={() => setTab('security')}
          className={`px-3 py-1.5 rounded-full ${
            tab === 'security' ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              tab === 'security' ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Encryption & E2EE
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('apps')}
          className={`px-3 py-1.5 rounded-full ${
            tab === 'apps' ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              tab === 'apps' ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Connected Apps
          </Text>
        </Pressable>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40, gap: 18 }}>
        {tab === 'apps' ? (
          <View className="gap-3">
            {loadingApps ? (
              <View className="py-8 items-center">
                <ActivityIndicator />
              </View>
            ) : apps.length === 0 ? (
              <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4">
                <Text className="text-xs text-zinc-500">
                  No Connected User Apps authorized on your account. User Apps are strictly blocked
                  from E2E encrypted chats.
                </Text>
              </View>
            ) : (
              apps.map((app) => (
                <View
                  key={app.botId}
                  className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-2.5"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex-1">
                      {app.name}
                    </Text>
                    <Pressable
                      disabled={revokingId === app.botId}
                      onPress={() => void handleRevoke(app.botId)}
                      className="px-3 py-1.5 rounded-lg bg-red-600"
                    >
                      <Text className="text-xs font-semibold text-white">
                        {revokingId === app.botId ? 'Revoking...' : 'Revoke Access'}
                      </Text>
                    </Pressable>
                  </View>
                  {app.description ? (
                    <Text className="text-xs text-zinc-500">{app.description}</Text>
                  ) : null}
                  <View className="flex-row flex-wrap gap-1.5">
                    {app.scopes.map((s) => (
                      <View
                        key={s}
                        className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800"
                      >
                        <Text className="text-[11px] font-mono text-zinc-700 dark:text-zinc-300">
                          {s}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))
            )}
          </View>
        ) : (
          <>
            <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 p-4 gap-2">
              <View className="flex-row items-center gap-2">
                <ShieldCheck size={18} color="#10b981" />
                <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  End-to-End Encryption Active
                </Text>
              </View>
              <Text className="text-xs text-zinc-500">
                Signed in as {user?.email || 'Nebron user'}. Private DMs and encrypted Space channels
                use per-device keys stored in hardware-backed SecureStore.
              </Text>
            </View>

            <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
              <Pressable
                onPress={() => router.push('/settings/sessions' as never)}
                className="flex-row items-center justify-between px-4 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800/70"
              >
                <View className="flex-row items-center gap-3">
                  <Smartphone size={17} color="#a1a1aa" />
                  <View>
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Active Sessions
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      Review and revoke signed-in devices
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#71717a" />
              </Pressable>

              <Pressable
                onPress={() => router.push('/settings/account' as never)}
                className="flex-row items-center justify-between px-4 py-3.5"
              >
                <View className="flex-row items-center gap-3">
                  <Lock size={17} color="#a1a1aa" />
                  <View>
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Account & Credentials
                    </Text>
                    <Text className="text-xs text-zinc-500">
                      Email verification & sign-out controls
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color="#71717a" />
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
