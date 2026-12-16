import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Lock, ShieldAlert, ShieldCheck, Smartphone, Terminal } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useAppTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth-store';
import {
  listConnectedUserApps,
  revokeConnectedUserApp,
  type ConnectedUserApp,
} from '@/lib/bot-interactions-api';

export default function SecuritySettingsScreen() {
  const { palette, shared } = useAppTheme();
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
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center gap-2.5 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
          accessibilityLabel="Back to Settings"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
          Security & E2EE
        </Text>
      </View>

      {/* Segmented Tabs */}
      <View className="px-4 pt-1 pb-2">
        <View className="flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
          <Pressable
            onPress={() => setTab('security')}
            className={`flex-1 py-2 rounded-full items-center ${
              tab === 'security'
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                : ''
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                tab === 'security'
                  ? 'text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Encryption & E2EE
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('apps')}
            className={`flex-1 py-2 rounded-full items-center ${
              tab === 'apps'
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                : ''
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                tab === 'apps'
                  ? 'text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              Connected Apps
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 pt-2" contentContainerStyle={{ paddingBottom: 44, gap: 16 }}>
        {tab === 'apps' ? (
          <View className="gap-3">
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-3.5 flex-row items-start gap-2.5">
              <ShieldAlert size={18} color={palette.secondary} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1 leading-5">
                Delegated User Apps can post and read public spaces on your behalf, but are strictly blocked from E2E encrypted chats.
              </Text>
            </View>

            {loadingApps ? (
              <View className="py-8 items-center">
                <ActivityIndicator color={palette.primary} />
              </View>
            ) : apps.length === 0 ? (
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center">
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No connected apps authorized.
                </Text>
              </View>
            ) : (
              apps.map((app) => (
                <View
                  key={app.botId}
                  className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-2.5"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                      <View className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                        <Terminal size={17} color={shared.storyUnviewed} />
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text
                          className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                          numberOfLines={1}
                        >
                          {app.name}
                        </Text>
                        {app.description ? (
                          <Text
                            className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                            numberOfLines={1}
                          >
                            {app.description}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <Pressable
                      disabled={revokingId === app.botId}
                      onPress={() => void handleRevoke(app.botId)}
                      className="px-3 py-1.5 rounded-full bg-light-error-container dark:bg-dark-error-container"
                    >
                      <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
                        {revokingId === app.botId ? 'Revoking...' : 'Revoke'}
                      </Text>
                    </Pressable>
                  </View>
                  {app.scopes.length > 0 ? (
                    <View className="flex-row flex-wrap gap-1.5">
                      {app.scopes.map((s) => (
                        <View
                          key={s}
                          className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container"
                        >
                          <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {s}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))
            )}
          </View>
        ) : (
          <>
            {/* Device Identity Key Card */}
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Device Identity Key
                </Text>
                <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex-row items-center gap-1">
                  <ShieldCheck size={12} color={shared.storyUnviewed} />
                  <Text
                    style={{ color: shared.storyUnviewed }}
                    className="text-[11px] font-mono font-medium"
                  >
                    Active
                  </Text>
                </View>
              </View>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-5">
                Signed in as {user?.email || 'Nebron user'}. Private DMs and encrypted Space channels use per-device keys stored in hardware-backed SecureStore. Nebron servers never have access to plaintext.
              </Text>
            </View>

            {/* Quick Links Card */}
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
              <Pressable
                onPress={() => router.push('/settings/sessions' as never)}
                className="flex-row items-center justify-between px-4 py-3.5 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 active:opacity-75"
              >
                <View className="flex-row items-center gap-3 flex-1">
                  <Smartphone size={17} color={palette.onSurfaceVariant} />
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                      Active Sessions
                    </Text>
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Review and revoke signed-in devices
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={palette.onSurfaceVariant} />
              </Pressable>

              <Pressable
                onPress={() => router.push('/settings/account' as never)}
                className="flex-row items-center justify-between px-4 py-3.5 active:opacity-75"
              >
                <View className="flex-row items-center gap-3 flex-1">
                  <Lock size={17} color={palette.onSurfaceVariant} />
                  <View className="flex-1">
                    <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                      Account & Credentials
                    </Text>
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Email verification & sign-out controls
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
