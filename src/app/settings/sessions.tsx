import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowLeft, Smartphone, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { authApi } from '@/lib/auth-api';

export default function SessionsSettingsScreen() {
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

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Active Sessions
          </Text>
        </View>
        {sessions.length > 1 ? (
          <Button
            size="sm"
            variant="destructive"
            title="Revoke Others"
            onPress={() => revokeOthers.mutate()}
          />
        ) : null}
      </View>

      {sessionsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(s) => s.sessionId}
          contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => {
            const label =
              [item.device?.os, item.device?.browser].filter(Boolean).join(' · ') ||
              item.device?.raw ||
              'Nebron Device';
            return (
              <View className="mb-3 flex-row items-center justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5">
                <View className="flex-row items-center gap-3 flex-1 mr-3">
                  <Smartphone size={18} color="#71717a" />
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                      <Text
                        className="text-sm font-medium text-zinc-900 dark:text-zinc-100 shrink"
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                      {item.isCurrent ? (
                        <View className="rounded-full bg-emerald-500/15 px-2 py-0.5">
                          <Text className="text-[10px] font-semibold text-emerald-500">Current</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text className="mt-0.5 text-xs text-zinc-500">
                      {item.ip || 'Unknown IP'} ·{' '}
                      {formatDistanceToNowStrict(new Date(item.lastActiveAt || item.createdAt), {
                        addSuffix: true,
                      })}
                    </Text>
                  </View>
                </View>
                {!item.isCurrent ? (
                  <Pressable
                    onPress={() => revokeOne.mutate(item.sessionId)}
                    className="p-2 rounded-lg bg-red-500/10"
                  >
                    <Trash2 size={16} color="#ef4444" />
                  </Pressable>
                ) : null}
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}
