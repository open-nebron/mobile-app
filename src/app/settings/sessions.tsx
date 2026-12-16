import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, Laptop, Smartphone, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { authApi } from '@/lib/auth-api';
import { useAppTheme } from '@/lib/theme';

export default function SessionsSettingsScreen() {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const sessionsQuery = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () => authApi.getSessions(),
  });

  const revokeOne = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });

  const revokeOthers = useMutation({
    mutationFn: () => authApi.revokeOtherSessions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
      showToast('Signed Out', 'All other active sessions were revoked.', 'success');
    },
  });

  const sessions = sessionsQuery.data?.sessions || [];
  const currentSession = sessions.find((s) => s.isCurrent);
  const otherSessions = sessions.filter((s) => !s.isCurrent);

  const renderDeviceLabel = (item: (typeof sessions)[number]) =>
    [item.device?.os, item.device?.browser].filter(Boolean).join(' · ') ||
    item.device?.raw ||
    'Nebron Device';

  return (
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center justify-between gap-2 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Back to Settings"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text
            className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface"
            numberOfLines={1}
          >
            Active Sessions
          </Text>
        </View>
        {otherSessions.length > 0 ? (
          <Pressable
            disabled={revokeOthers.isPending}
            onPress={() => revokeOthers.mutate()}
            className="px-3 py-1.5 rounded-full bg-light-error-container dark:bg-dark-error-container active:opacity-80"
          >
            <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
              {revokeOthers.isPending ? 'Revoking...' : 'Revoke Others'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {sessionsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-4 pt-2"
          contentContainerStyle={{ paddingBottom: 44, gap: 16 }}
        >
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Devices currently signed into your Nebron account. Revoking a session signs that device out immediately.
          </Text>

          {currentSession ? (
            <View className="gap-1.5">
              <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                This Device
              </Text>
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex-row items-start gap-3">
                <View className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                  <Smartphone size={18} color={shared.storyUnviewed} />
                </View>
                <View className="flex-1 min-w-0 gap-1">
                  <View className="flex-row items-center gap-2 flex-wrap">
                    <Text
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
                      {renderDeviceLabel(currentSession)}
                    </Text>
                    <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                      <Text
                        style={{ color: shared.storyUnviewed }}
                        className="text-[11px] font-mono font-medium"
                      >
                        Current
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {currentSession.ip || 'Unknown IP'} · Active now
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          <View className="gap-1.5">
            <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Other Devices
            </Text>
            {otherSessions.length === 0 ? (
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-5 items-center">
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No other active sessions.
                </Text>
              </View>
            ) : (
              <View className="gap-2.5">
                {otherSessions.map((item) => {
                  const label = renderDeviceLabel(item);
                  const isDesktop = /mac|win|linux|chrome|firefox|safari|arc/i.test(label);
                  return (
                    <View
                      key={item.sessionId}
                      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex-row items-center justify-between gap-3"
                    >
                      <View className="flex-row items-start gap-3 flex-1 min-w-0">
                        <View className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                          {isDesktop ? (
                            <Laptop size={18} color={palette.onSurfaceVariant} />
                          ) : (
                            <Smartphone size={18} color={palette.onSurfaceVariant} />
                          )}
                        </View>
                        <View className="flex-1 min-w-0 gap-0.5">
                          <Text
                            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                            numberOfLines={1}
                          >
                            {label}
                          </Text>
                          <Text
                            className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            numberOfLines={1}
                          >
                            {item.ip || 'Unknown IP'} ·{' '}
                            {formatDistanceToNowStrict(
                              new Date(item.lastActiveAt || item.createdAt),
                              { addSuffix: true }
                            )}
                          </Text>
                        </View>
                      </View>
                      <Pressable
                        disabled={revokeOne.isPending}
                        onPress={() => revokeOne.mutate(item.sessionId)}
                        className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                        accessibilityLabel={`Revoke ${label}`}
                      >
                        <Trash2 size={16} color={palette.error} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
