import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Lock,
  Plus,
  ShieldAlert,
  Terminal,
  UserPlus,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import {
  authorizeUserApp,
  getDirectoryAppDetail,
  installBotInSpace,
} from '@/lib/bot-interactions-api';
import { spacesApi } from '@/lib/spaces-api';

export default function MobileAppProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const appId = String(id ?? '');
  const [selectedSpaceId, setSelectedSpaceId] = React.useState('');
  const [installingSpace, setInstallingSpace] = React.useState(false);
  const [authorizingUser, setAuthorizingUser] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['directory', 'app', appId],
    queryFn: () => getDirectoryAppDetail(appId),
    enabled: Boolean(appId),
  });

  const spacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
  });

  const spaces = spacesQuery.data ?? [];
  React.useEffect(() => {
    if (!selectedSpaceId && spaces.length > 0) {
      setSelectedSpaceId(spaces[0].id);
    }
  }, [spaces, selectedSpaceId]);

  const app = detailQuery.data?.app;
  const commands = detailQuery.data?.commands ?? [];
  const selectedSpace = spaces.find((s) => s.id === selectedSpaceId);

  const handleAddToServer = async () => {
    if (!app || !selectedSpaceId) return;
    setInstallingSpace(true);
    try {
      const res = await installBotInSpace(app.id, selectedSpaceId);
      showToast(
        res.spaceEncryptionEnabled
          ? `Added to ${selectedSpace?.name}. E2E messages stay hidden from the bot.`
          : `Added ${app.name} to ${selectedSpace?.name}.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to add bot to Space');
    } finally {
      setInstallingSpace(false);
    }
  };

  const handleAddToAccount = async () => {
    if (!app) return;
    setAuthorizingUser(true);
    try {
      await authorizeUserApp(app.id);
      showToast(`Authorized ${app.name} on your account.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not authorize User App');
    } finally {
      setAuthorizingUser(false);
    }
  };

  return (
    <Screen edges={['top']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <Pressable onPress={() => router.back()} className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900">
          <ArrowLeft size={18} color="#71717a" />
        </Pressable>
        <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
          {app?.name || 'App Profile'}
        </Text>
      </View>

      {detailQuery.isLoading ? (
        <View className="py-16 items-center">
          <ActivityIndicator />
        </View>
      ) : !app ? (
        <View className="p-6">
          <Text className="text-sm text-red-500">Could not load this app profile.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
          {!app.isVerified ? (
            <View className="flex-row items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
              <ShieldAlert size={16} color="#f59e0b" />
              <Text className="flex-1 text-xs text-amber-700 dark:text-amber-300">
                Unverified app. Inspect permissions before adding to your Spaces or Account.
              </Text>
            </View>
          ) : null}

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 gap-3">
            <View className="flex-row items-center gap-3">
              <View className="w-14 h-14 rounded-2xl bg-indigo-500/15 items-center justify-center overflow-hidden">
                {app.avatarUrl ? (
                  <Image source={{ uri: app.avatarUrl }} className="w-14 h-14" />
                ) : (
                  <Bot size={26} color="#6366f1" />
                )}
              </View>
              <View className="flex-1">
                <View className="flex-row items-center gap-1.5">
                  <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                    {app.name}
                  </Text>
                  {app.isVerified ? <CheckCircle2 size={15} color="#10b981" /> : null}
                </View>
                <Text className="text-xs text-zinc-500">
                  {app.category} • {app.installCount} installs
                </Text>
              </View>
            </View>
            <Text className="text-sm text-zinc-600 dark:text-zinc-300">
              {app.description || 'No description provided.'}
            </Text>
          </View>

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 gap-3">
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Add to Server
            </Text>
            {spaces.length === 0 ? (
              <Text className="text-xs text-zinc-500">No Spaces available yet.</Text>
            ) : (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {spaces.map((sp) => {
                    const active = sp.id === selectedSpaceId;
                    return (
                      <Pressable
                        key={sp.id}
                        onPress={() => setSelectedSpaceId(sp.id)}
                        className={`mr-2 rounded-xl px-3 py-2 border ${
                          active
                            ? 'border-indigo-500 bg-indigo-500/15'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {sp.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {selectedSpace?.encryptionEnabled ? (
                  <View className="flex-row items-center gap-1.5">
                    <Lock size={12} color="#f59e0b" />
                    <Text className="text-[11px] text-amber-600 dark:text-amber-300">
                      E2E enabled: bot cannot read encrypted channel messages.
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  onPress={() => void handleAddToServer()}
                  disabled={installingSpace || !selectedSpaceId}
                  className="flex-row items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3"
                >
                  <Plus size={16} color="#ffffff" />
                  <Text className="text-sm font-semibold text-white">
                    {installingSpace ? 'Installing...' : 'Add to Server'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 gap-3">
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Add to My Account
            </Text>
            <Text className="text-xs text-zinc-500">
              {app.user_app_scopes.length > 0
                ? `Scopes: ${app.user_app_scopes.join(', ')}`
                : 'Authorize this app on your Nebron account (blocked in E2E chats).'}
            </Text>
            <Pressable
              onPress={() => void handleAddToAccount()}
              disabled={authorizingUser}
              className="flex-row items-center justify-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 py-3"
            >
              <UserPlus size={16} color="#6366f1" />
              <Text className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                {authorizingUser ? 'Authorizing...' : 'Add to My Account'}
              </Text>
            </Pressable>
          </View>

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 gap-2">
            <View className="flex-row items-center gap-2">
              <Terminal size={15} color="#6366f1" />
              <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Commands ({commands.length})
              </Text>
            </View>
            {commands.length === 0 ? (
              <Text className="text-xs text-zinc-500">No commands registered yet.</Text>
            ) : (
              commands.map((cmd) => (
                <View
                  key={cmd.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5"
                >
                  <Text className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    /{cmd.name}
                  </Text>
                  <Text className="text-xs text-zinc-500 mt-0.5">{cmd.description}</Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
