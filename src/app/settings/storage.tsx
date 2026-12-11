import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, HardDrive, RefreshCw } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { apiRequest } from '@/lib/api-client';

interface QuotaSubscription {
  storageSynced?: boolean;
  usedBytes: number;
  limitBytes: number;
  nebronChatBytes?: number;
  driveFilesBytes?: number;
  planName?: string;
}

function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0MB';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    const val = bytes / gb;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}GB`;
  }
  const valMb = bytes / mb;
  if (valMb < 1) {
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }
  return `${Math.round(valMb)}MB`;
}

export default function StorageSettingsScreen() {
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

  const chatPct = Math.min(100, (nebronChatBytes / limitBytes) * 100);
  const otherPct = Math.min(100 - chatPct, (otherUsedBytes / limitBytes) * 100);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-4 py-3 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1.5 rounded-full">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View>
            <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Storage & Quota
            </Text>
            <Text className="text-[11px] text-zinc-500">
              Shared cloud storage & chat media
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => void refetch()}
          disabled={isFetching}
          className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-900"
        >
          <RefreshCw size={16} color="#71717a" />
        </Pressable>
      </View>

      <ScrollView className="flex-1 px-4 pt-4">
        <View className="rounded-3xl bg-zinc-100/80 dark:bg-zinc-900 p-4">
          <View className="flex-row items-center gap-2 mb-3">
            <HardDrive size={18} color="#3b82f6" />
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Cloud Storage Usage
            </Text>
          </View>

          {isLoading ? (
            <ActivityIndicator />
          ) : data?.storageSynced === false ? (
            <Text className="text-sm text-zinc-500">
              Storage syncing... Please log out and log in again to initialize your cloud quota.
            </Text>
          ) : isError ? (
            <Text className="text-sm text-red-500">Could not load storage quota.</Text>
          ) : (
            <View className="gap-3">
              <View className="h-3 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex-row">
                {chatPct > 0 ? (
                  <View
                    className="h-full bg-indigo-500"
                    style={{ width: `${chatPct}%` }}
                  />
                ) : null}
                {otherPct > 0 ? (
                  <View
                    className="h-full bg-sky-500"
                    style={{ width: `${otherPct}%` }}
                  />
                ) : null}
              </View>

              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Used: {formatStorageBytes(usedBytes)} of {formatStorageBytes(limitBytes)}. (Nebron Chats: {formatStorageBytes(nebronChatBytes)})
              </Text>

              <View className="flex-row flex-wrap gap-4 pt-1">
                <View className="flex-row items-center gap-1.5">
                  <View className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                  <Text className="text-xs text-zinc-500">
                    Nebron Chats ({formatStorageBytes(nebronChatBytes)})
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  <View className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  <Text className="text-xs text-zinc-500">
                    Other ({formatStorageBytes(otherUsedBytes)})
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
