import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, Check, UserPlus, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { exploreApi } from '@/lib/explore-api';

type ReqTab = 'incoming' | 'outgoing';

export default function FollowRequestsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [tab, setTab] = React.useState<ReqTab>('incoming');

  const incomingQuery = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => exploreApi.listIncomingRequests(40),
  });

  const outgoingQuery = useQuery({
    queryKey: ['outgoing-follow-requests'],
    queryFn: () => exploreApi.listOutgoingRequests(40),
    enabled: tab === 'outgoing',
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => exploreApi.approveFollowRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast('Approved', 'Follower request accepted.', 'success');
    },
    onError: (err: Error) => {
      showToast('Approve failed', err.message || 'Could not approve.', 'error');
    },
  });

  const declineMutation = useMutation({
    mutationFn: (id: string) => exploreApi.cancelIncomingFollowRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => exploreApi.declineFollowRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['outgoing-follow-requests'] });
      showToast('Request Withdrawn', undefined, 'success');
    },
  });

  const incoming = incomingQuery.data?.data || [];
  const outgoing = outgoingQuery.data?.data || [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          Follow Requests
        </Text>
      </View>

      <View className="flex-row border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        {([
          { key: 'incoming', label: `Incoming (${incoming.length})` },
          { key: 'outgoing', label: `Sent (${outgoing.length})` },
        ] as const).map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              className={`flex-1 py-3 items-center border-b-2 ${
                active ? 'border-zinc-900 dark:border-zinc-100' : 'border-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                }`}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'incoming' ? (
        <FlatList
          data={incoming}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={incomingQuery.isRefetching}
              onRefresh={() => {
                void incomingQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            incomingQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : (
              <View className="py-20 items-center gap-2 px-6">
                <UserPlus size={28} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No pending follow requests
                </Text>
                <Text className="text-xs text-zinc-500 text-center">
                  Requests from people wanting to follow your private account appear here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2">
              <Pressable
                onPress={() => router.push(`/users/${item.requester.userId}` as never)}
                className="flex-row items-center gap-3 flex-1 min-w-0"
              >
                <Avatar
                  uri={item.requester.avatarUrl}
                  name={item.requester.name || item.requester.username}
                  size="sm"
                />
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-1">
                    <Text
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                      numberOfLines={1}
                    >
                      {item.requester.name || item.requester.username}
                    </Text>
                    {item.requester.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                  </View>
                  <Text className="text-xs text-zinc-500" numberOfLines={1}>
                    @{item.requester.username}
                  </Text>
                </View>
              </Pressable>
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  disabled={approveMutation.isPending}
                  onPress={() => approveMutation.mutate(item.id)}
                  className="h-8 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 flex-row items-center gap-1"
                >
                  <Check size={14} color="#10b981" />
                  <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                    Approve
                  </Text>
                </Pressable>
                <Pressable
                  disabled={declineMutation.isPending}
                  onPress={() => declineMutation.mutate(item.id)}
                  className="h-8 w-8 rounded-lg border border-zinc-300 dark:border-zinc-700 items-center justify-center"
                >
                  <X size={14} color="#71717a" />
                </Pressable>
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={outgoing}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={outgoingQuery.isRefetching}
              onRefresh={() => {
                void outgoingQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            outgoingQuery.isLoading ? (
              <ActivityIndicator className="my-12" />
            ) : (
              <View className="py-20 items-center gap-2 px-6">
                <UserPlus size={28} color="#71717a" />
                <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  No outgoing requests
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2">
              <Pressable
                onPress={() => router.push(`/users/${item.recipient.userId}` as never)}
                className="flex-row items-center gap-3 flex-1 min-w-0"
              >
                <Avatar
                  uri={item.recipient.avatarUrl}
                  name={item.recipient.name || item.recipient.username}
                  size="sm"
                />
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-1">
                    <Text
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                      numberOfLines={1}
                    >
                      {item.recipient.name || item.recipient.username}
                    </Text>
                    {item.recipient.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                  </View>
                  <Text className="text-xs text-zinc-500" numberOfLines={1}>
                    @{item.recipient.username}
                  </Text>
                </View>
              </Pressable>
              <Button
                size="sm"
                variant="outline"
                title="Withdraw"
                disabled={withdrawMutation.isPending}
                onPress={() => withdrawMutation.mutate(item.id)}
              />
            </View>
          )}
        />
      )}
    </Screen>
  );
}
