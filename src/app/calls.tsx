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
import { useQuery } from '@tanstack/react-query';
import { format, formatDistanceToNow, isToday, isYesterday } from 'date-fns';
import {
  ArrowLeft,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Video,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import {
  computeCallDurationSeconds,
  formatCallDuration,
  voiceApi,
  type CallRecord,
} from '@/lib/voice-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCallStore } from '@/stores/call-store';

type CallListItem =
  | { type: 'header'; id: string; label: string }
  | { type: 'call'; id: string; call: CallRecord };

function CallHistoryRow({
  call,
  currentUserId,
}: {
  call: CallRecord;
  currentUserId: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isOutgoing = call.callerId === currentUserId;
  const peerId = isOutgoing ? call.calleeId : call.callerId;

  const peerQuery = useQuery({
    queryKey: ['user', peerId],
    queryFn: () => profileApi.getUserById(peerId),
    enabled: Boolean(peerId),
    staleTime: 120_000,
  });

  const peer = peerQuery.data;
  const displayName = peer?.name || peer?.username || 'Nebron User';
  const durationSec = computeCallDurationSeconds(call);
  const wasAccepted = Boolean(
    call.acceptedAt || call.state === 'accepted' || durationSec > 0
  );

  let statusLabel = 'Completed';
  let statusColor = '#a1a1aa';
  let statusIcon = isOutgoing ? (
    <PhoneOutgoing size={14} color="#10b981" />
  ) : (
    <PhoneIncoming size={14} color="#3b82f6" />
  );

  if (!wasAccepted) {
    if (call.state === 'missed' || call.state === 'timed_out') {
      statusLabel = 'Missed';
      statusColor = '#ef4444';
      statusIcon = <PhoneMissed size={14} color="#ef4444" />;
    } else if (call.state === 'rejected' || call.state === 'cancelled') {
      statusLabel = isOutgoing ? 'Cancelled' : 'Declined';
      statusColor = '#a1a1aa';
      statusIcon = <PhoneOff size={14} color="#a1a1aa" />;
    } else if (call.state === 'ringing') {
      statusLabel = 'Ringing';
      statusColor = '#3b82f6';
    } else {
      statusLabel = call.state;
    }
  } else if (durationSec > 0) {
    statusLabel = formatCallDuration(durationSec);
  }

  let timeText = call.startedAt;
  try {
    const dt = new Date(call.startedAt);
    timeText = `${format(dt, 'h:mm a')} · ${formatDistanceToNow(dt, { addSuffix: true })}`;
  } catch {
    // Fallback to ISO timestamp
  }

  const handleCallBack = async (mode: 'audio' | 'video') => {
    try {
      await useCallStore.getState().startDirectCall(peerId, mode);
    } catch (err) {
      showToast(
        'Call Unavailable',
        err instanceof Error ? err.message : 'Open Messages to call this contact.',
        'error'
      );
    }
  };

  return (
    <Pressable
      onPress={() => router.push(`/users/${peerId}` as never)}
      className="flex-row items-center justify-between gap-3 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5 active:opacity-80"
    >
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <Avatar uri={peer?.avatarUrl} name={displayName} size="md" />
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {call.mode === 'video' ? <Video size={13} color="#a1a1aa" /> : null}
          </View>
          <View className="flex-row items-center gap-1.5 mt-0.5">
            {statusIcon}
            <Text className="text-xs font-medium" style={{ color: statusColor }}>
              {isOutgoing ? 'Outgoing' : 'Incoming'} · {statusLabel}
            </Text>
          </View>
          <Text className="text-[11px] text-zinc-500 mt-0.5" numberOfLines={1}>
            {timeText}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center gap-2">
        <Pressable
          onPress={() => void handleCallBack('audio')}
          className="w-9 h-9 rounded-full bg-zinc-200/80 dark:bg-zinc-800 items-center justify-center"
          accessibilityLabel={`Voice call ${displayName}`}
        >
          <PhoneCall size={15} color="#a1a1aa" />
        </Pressable>
        <Pressable
          onPress={() => void handleCallBack('video')}
          className="w-9 h-9 rounded-full bg-zinc-200/80 dark:bg-zinc-800 items-center justify-center"
          accessibilityLabel={`Video call ${displayName}`}
        >
          <Video size={15} color="#a1a1aa" />
        </Pressable>
      </View>
    </Pressable>
  );
}

export default function CallsScreen() {
  const router = useRouter();
  const currentUserId = useAuthStore((s) => s.user?.userId || '');

  const callsQuery = useQuery({
    queryKey: ['call-history'],
    queryFn: () => voiceApi.getCallHistory({ limit: 30 }),
  });

  const rows = React.useMemo<CallListItem[]>(() => {
    const calls = callsQuery.data?.data ?? [];
    const groups = new Map<string, CallRecord[]>();

    for (const call of calls) {
      let label = 'Earlier';
      try {
        const d = new Date(call.startedAt);
        if (isToday(d)) label = 'Today';
        else if (isYesterday(d)) label = 'Yesterday';
        else label = format(d, 'MMMM d, yyyy');
      } catch {
        label = 'Earlier';
      }
      const list = groups.get(label) || [];
      list.push(call);
      groups.set(label, list);
    }

    const out: CallListItem[] = [];
    groups.forEach((groupCalls, label) => {
      out.push({ type: 'header', id: `hdr-${label}`, label });
      groupCalls.forEach((call) => {
        out.push({ type: 'call', id: call.id, call });
      });
    });
    return out;
  }, [callsQuery.data]);

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="h-14 px-4 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Voice & Video Calls
            </Text>
            <Text className="text-[11px] text-zinc-500">Recent call history</Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push('/(tabs)/chat' as never)}
          className="flex-row items-center gap-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5"
        >
          <MessageSquare size={14} color="#a1a1aa" />
          <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            Messages
          </Text>
        </Pressable>
      </View>

      {callsQuery.isLoading ? (
        <CardListSkeleton count={5} />
      ) : callsQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text className="text-sm font-medium text-red-500">
            Failed to load call history.
          </Text>
          <Pressable
            onPress={() => void callsQuery.refetch()}
            className="rounded-xl bg-zinc-200 dark:bg-zinc-800 px-4 py-2"
          >
            <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={callsQuery.isRefetching}
              onRefresh={() => void callsQuery.refetch()}
              tintColor="#71717a"
            />
          }
          contentContainerClassName="px-4 pt-3 pb-10 gap-2.5"
          ListEmptyComponent={
            <View className="py-20 items-center gap-2.5 px-6">
              <View className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center">
                <Phone size={22} color="#71717a" />
              </View>
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No calls yet
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Start a real-time call with any contact directly from a 1:1 conversation.
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/chat' as never)}
                className="mt-2 rounded-full bg-zinc-900 dark:bg-zinc-100 px-4 py-2"
              >
                <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                  Start a Conversation
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <Text className="mt-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {item.label}
              </Text>
            ) : (
              <CallHistoryRow call={item.call} currentUserId={currentUserId} />
            )
          }
        />
      )}
    </Screen>
  );
}
