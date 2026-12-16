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
  BadgeCheck,
  Bot,
  Lock,
  ShieldAlert,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import {
  authorizeUserApp,
  getDirectoryAppDetail,
  installBotInSpace,
} from '@/lib/bot-interactions-api';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';

export default function MobileAppProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette, shared } = useAppTheme();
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
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text
          className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface flex-1"
          numberOfLines={1}
        >
          {app?.name || 'App Profile'}
        </Text>
      </View>

      {detailQuery.isLoading ? (
        <View className="py-16 items-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : !app ? (
        <View className="p-6">
          <Text style={{ color: palette.error }} className="text-sm">
            Could not load this app profile.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 16 }}>
          {!app.isVerified ? (
            <View className="flex-row items-center gap-2.5 rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5">
              <ShieldAlert size={16} color={palette.secondary} />
              <Text className="flex-1 text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Unverified app. Inspect permissions before adding to your Spaces or Account.
              </Text>
            </View>
          ) : null}

          {/* App Hero Card */}
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3.5">
            <View className="flex-row items-center gap-3">
              <View className="w-14 h-14 rounded-lg bg-light-surface-container dark:bg-dark-surface-container items-center justify-center overflow-hidden">
                {app.avatarUrl ? (
                  <Image source={{ uri: app.avatarUrl }} className="w-14 h-14" />
                ) : (
                  <Bot size={26} color={shared.storyUnviewed} />
                )}
              </View>
              <View className="flex-1 min-w-0">
                <View className="flex-row items-center gap-1.5">
                  <Text
                    className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface shrink"
                    numberOfLines={1}
                  >
                    {app.name}
                  </Text>
                  {app.isVerified ? <BadgeCheck size={16} color={shared.infoBlue} /> : null}
                </View>
                <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {app.category} · {app.installCount} installs
                </Text>
              </View>
            </View>

            <Text className="text-sm leading-5 text-light-on-surface dark:text-dark-on-surface">
              {app.description || 'No description provided.'}
            </Text>

            {spaces.length > 0 ? (
              <View className="gap-2">
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Target Space
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
                  {spaces.map((sp) => {
                    const active = sp.id === selectedSpaceId;
                    return (
                      <Pressable
                        key={sp.id}
                        onPress={() => setSelectedSpaceId(sp.id)}
                        style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                        className={`rounded-full px-3 py-1.5 ${
                          active
                            ? ''
                            : 'bg-light-surface-container dark:bg-dark-surface-container'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active
                              ? 'text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {sp.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {selectedSpace?.encryptionEnabled ? (
                  <View className="flex-row items-center gap-1.5">
                    <Lock size={12} color={palette.secondary} />
                    <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      E2E enabled: bot cannot read encrypted channel messages.
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            <View className="flex-row gap-2.5 pt-0.5">
              <Pressable
                onPress={() => void handleAddToServer()}
                disabled={installingSpace || !selectedSpaceId}
                style={{
                  backgroundColor: shared.storyUnviewed,
                  opacity: installingSpace || !selectedSpaceId ? 0.5 : 1,
                }}
                className="flex-1 py-2.5 rounded-full items-center justify-center active:opacity-85"
              >
                <Text className="text-xs font-semibold text-dark-on-primary">
                  {installingSpace ? 'Adding...' : 'Add to Space'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleAddToAccount()}
                disabled={authorizingUser}
                className="flex-1 py-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {authorizingUser ? 'Authorizing...' : 'Authorize App'}
                </Text>
              </Pressable>
            </View>

            {app.user_app_scopes.length > 0 ? (
              <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Scopes: {app.user_app_scopes.join(', ')}
              </Text>
            ) : null}
          </View>

          {/* Slash Commands */}
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-2.5">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Slash Commands ({commands.length})
            </Text>
            {commands.length === 0 ? (
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No commands registered yet.
              </Text>
            ) : (
              commands.map((cmd) => (
                <View
                  key={cmd.id}
                  className="rounded-md bg-light-surface-container dark:bg-dark-surface-container p-3 gap-1"
                >
                  <Text
                    style={{ color: shared.storyUnviewed }}
                    className="font-mono text-xs font-medium"
                  >
                    /{cmd.name}
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {cmd.description}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
