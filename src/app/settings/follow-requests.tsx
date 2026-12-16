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
import { ArrowLeft, BadgeCheck, UserPlus } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { exploreApi } from '@/lib/explore-api';
import { useAppTheme } from '@/lib/theme';

type ReqTab = 'incoming' | 'outgoing';

export default function FollowRequestsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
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
      <View className="flex-row items-center gap-3 px-4 py-3 bg-light-background dark:bg-dark-background">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Follow Requests
        </Text>
      </View>

      <View className="px-4 pb-3 pt-1">
        <View className="flex-row rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low p-1">
          {([
            { key: 'incoming', label: `Incoming (${incoming.length})` },
            { key: 'outgoing', label: `Sent (${outgoing.length})` },
          ] as const).map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                className={`flex-1 py-2 rounded-full items-center ${
                  active
                    ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                    : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {tab === 'incoming' ? (
        <FlatList
          data={incoming}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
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
              <ActivityIndicator className="my-12" color={palette.primary} />
            ) : (
              <View className="mt-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <UserPlus size={20} color={palette.onSurfaceVariant} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No pending follow requests
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  Requests from people wanting to follow your private account appear here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3">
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
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                      numberOfLines={1}
                    >
                      {item.requester.name || item.requester.username}
                    </Text>
                    {item.requester.verified ? (
                      <BadgeCheck size={14} color={shared.infoBlue} />
                    ) : null}
                  </View>
                  <Text
                    className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                    numberOfLines={1}
                  >
                    @{item.requester.username}
                  </Text>
                </View>
              </Pressable>
              <View className="flex-row items-center gap-2">
                <Pressable
                  disabled={approveMutation.isPending}
                  onPress={() => approveMutation.mutate(item.id)}
                  style={{ backgroundColor: shared.storyUnviewed }}
                  className="px-3.5 py-2 rounded-full items-center justify-center active:opacity-80"
                >
                  <Text className="text-xs font-semibold text-dark-on-primary">
                    Approve
                  </Text>
                </Pressable>
                <Pressable
                  disabled={declineMutation.isPending}
                  onPress={() => declineMutation.mutate(item.id)}
                  className="px-3.5 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
                >
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Decline
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={outgoing}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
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
              <ActivityIndicator className="my-12" color={palette.primary} />
            ) : (
              <View className="mt-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center mb-1">
                  <UserPlus size={20} color={palette.onSurfaceVariant} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  No outgoing requests
                </Text>
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                  Follow requests you have sent to private accounts will appear here.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3">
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
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                      numberOfLines={1}
                    >
                      {item.recipient.name || item.recipient.username}
                    </Text>
                    {item.recipient.verified ? (
                      <BadgeCheck size={14} color={shared.infoBlue} />
                    ) : null}
                  </View>
                  <Text
                    className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                    numberOfLines={1}
                  >
                    @{item.recipient.username}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                disabled={withdrawMutation.isPending}
                onPress={() => withdrawMutation.mutate(item.id)}
                className="px-3.5 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center active:opacity-80"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Withdraw
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </Screen>
  );
}
