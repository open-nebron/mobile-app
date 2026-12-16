import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { apiRequest } from '@/lib/api-client';
import { useAppTheme } from '@/lib/theme';

interface QuotaSubscription {
  storageSynced?: boolean;
  usedBytes: number;
  limitBytes: number;
  nebronChatBytes?: number;
  driveFilesBytes?: number;
  planName?: string;
}

function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    const val = bytes / gb;
    return `${Number.isInteger(val) ? val : val.toFixed(1)} GB`;
  }
  const valMb = bytes / mb;
  if (valMb < 1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${Math.round(valMb)} MB`;
}

export default function StorageSettingsScreen() {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['media-quota'],
    queryFn: () => apiRequest<QuotaSubscription>('chat', '/media/quota'),
    staleTime: 30_000,
  });

  const usedBytes = data?.usedBytes ?? 0;
  const limitBytes = Math.max(1, data?.limitBytes ?? 5 * 1024 * 1024 * 1024);
  const nebronChatBytes = Math.min(usedBytes, data?.nebronChatBytes ?? 0);
  const otherUsedBytes = Math.max(0, usedBytes - nebronChatBytes);
  const availableBytes = Math.max(0, limitBytes - usedBytes);

  const totalPct = Math.min(100, Math.round((usedBytes / limitBytes) * 100));
  const chatPct = Math.min(100, (nebronChatBytes / limitBytes) * 100);
  const otherPct = Math.min(100 - chatPct, (otherUsedBytes / limitBytes) * 100);

  return (
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center justify-between px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <View className="flex-row items-center gap-2.5">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Back to Settings"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
            Storage & Quota
          </Text>
        </View>
        <Pressable
          onPress={() => void refetch()}
          disabled={isFetching}
          className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low flex-row items-center gap-1.5 active:opacity-80"
          accessibilityLabel="Refresh storage usage"
        >
          <RefreshCw size={13} color={palette.onSurface} />
          <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            {isFetching ? 'Syncing...' : 'Refresh'}
          </Text>
        </Pressable>
      </View>

      <ScrollView className="flex-1 px-4 pt-2">
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-4">
          {isLoading ? (
            <ActivityIndicator className="my-6" color={palette.primary} />
          ) : data?.storageSynced === false ? (
            <Text className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Storage syncing... Please log out and log in again to initialize your cloud quota.
            </Text>
          ) : isError ? (
            <Text className="text-sm text-light-error dark:text-dark-error">
              Could not load storage quota.
            </Text>
          ) : (
            <>
              <View className="flex-row items-end justify-between">
                <View>
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Cloud Storage Usage
                  </Text>
                  <Text className="text-2xl font-bold text-light-on-surface dark:text-dark-on-surface mt-0.5">
                    {formatStorageBytes(usedBytes)}
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    of {formatStorageBytes(limitBytes)} used
                  </Text>
                </View>
                <Text
                  style={{ color: shared.storyUnviewed }}
                  className="text-sm font-mono font-semibold"
                >
                  {totalPct}%
                </Text>
              </View>

              {/* Stacked Progress Bar */}
              <View className="h-3 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden flex-row">
                {chatPct > 0 ? (
                  <View
                    className="h-full"
                    style={{ width: `${chatPct}%`, backgroundColor: shared.storyUnviewed }}
                  />
                ) : null}
                {otherPct > 0 ? (
                  <View
                    className="h-full"
                    style={{ width: `${otherPct}%`, backgroundColor: shared.infoBlue }}
                  />
                ) : null}
              </View>

              {/* Breakdown Legend */}
              <View className="gap-2.5 pt-1">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <View
                      style={{ backgroundColor: shared.storyUnviewed }}
                      className="w-2.5 h-2.5 rounded-full"
                    />
                    <Text className="text-sm text-light-on-surface dark:text-dark-on-surface">
                      Nebron Chats & Media
                    </Text>
                  </View>
                  <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatStorageBytes(nebronChatBytes)}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <View
                      style={{ backgroundColor: shared.infoBlue }}
                      className="w-2.5 h-2.5 rounded-full"
                    />
                    <Text className="text-sm text-light-on-surface dark:text-dark-on-surface">
                      Other / Drive Storage
                    </Text>
                  </View>
                  <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatStorageBytes(otherUsedBytes)}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                  <View className="flex-row items-center gap-2">
                    <View className="w-2.5 h-2.5 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest" />
                    <Text className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Available Space
                    </Text>
                  </View>
                  <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatStorageBytes(availableBytes)}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
