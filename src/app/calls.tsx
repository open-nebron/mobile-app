import * as React from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import {
  ArrowLeft,
  MessageSquare,
  Phone,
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
import { useAppTheme } from '@/lib/theme';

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
  const { palette, shared } = useAppTheme();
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
  let statusColor = palette.onSurfaceVariant;
  let isMissed = false;
  let statusIcon = isOutgoing ? (
    <PhoneOutgoing size={13} color={shared.storyUnviewed} />
  ) : (
    <PhoneIncoming size={13} color={shared.storyUnviewed} />
  );

  if (isOutgoing && wasAccepted) {
    statusColor = shared.storyUnviewed;
  }

  if (!wasAccepted) {
    if (call.state === 'missed' || call.state === 'timed_out') {
      isMissed = true;
      statusLabel = 'Missed';
      statusColor = palette.error;
      statusIcon = <PhoneMissed size={13} color={palette.error} />;
    } else if (call.state === 'rejected' || call.state === 'cancelled') {
      statusLabel = isOutgoing ? 'Cancelled' : 'Declined';
      statusColor = palette.onSurfaceVariant;
      statusIcon = <PhoneOff size={13} color={palette.onSurfaceVariant} />;
    } else if (call.state === 'ringing') {
      statusLabel = 'Ringing';
      statusColor = shared.infoBlue;
    } else {
      statusLabel = call.state;
    }
  } else if (durationSec > 0) {
    statusLabel = formatCallDuration(durationSec);
  }

  let timeText = call.startedAt;
  try {
    const dt = new Date(call.startedAt);
    timeText = isToday(dt)
      ? format(dt, 'h:mm a')
      : isYesterday(dt)
        ? 'Yesterday'
        : format(dt, 'MMM d');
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
      className="flex-row items-center justify-between gap-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 active:opacity-80"
    >
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <Avatar uri={peer?.avatarUrl} name={displayName} size="md" />
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-1.5">
            <Text
              style={isMissed ? { color: palette.error } : undefined}
              className={`text-sm font-semibold shrink ${
                isMissed ? '' : 'text-light-on-surface dark:text-dark-on-surface'
              }`}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {call.mode === 'video' ? <Video size={13} color={palette.onSurfaceVariant} /> : null}
          </View>
          <View className="flex-row items-center gap-1 mt-0.5">
            {statusIcon}
            <Text className="font-mono text-xs shrink" style={{ color: statusColor }} numberOfLines={1}>
              {isMissed ? `Missed · ${timeText}` : `${isOutgoing ? 'Outgoing' : 'Incoming'} · ${statusLabel} · ${timeText}`}
            </Text>
          </View>
        </View>
      </View>

      <View className="flex-row items-center gap-1.5">
        <Pressable
          onPress={() => void handleCallBack('audio')}
          className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
          accessibilityLabel={`Voice call ${displayName}`}
        >
          <Phone size={16} color={shared.storyUnviewed} />
        </Pressable>
        <Pressable
          onPress={() => void handleCallBack('video')}
          className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
          accessibilityLabel={`Video call ${displayName}`}
        >
          <Video size={16} color={palette.onSurface} />
        </Pressable>
      </View>
    </Pressable>
  );
}

export default function CallsScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();
  const currentUserId = useAuthStore((s) => s.user?.userId || '');

  const callsQuery = useQuery({
    queryKey: ['call-history'],
    queryFn: () => voiceApi.getCallHistory({ limit: 30 }),
  });

  const activeCallQuery = useQuery({
    queryKey: ['active-call'],
    queryFn: () => voiceApi.getActiveCall(),
    refetchInterval: 8_000,
    staleTime: 4_000,
  });

  const activeCall = activeCallQuery.data?.call || null;
  const activeIsOutgoing = activeCall ? activeCall.callerId === currentUserId : false;
  const activePeerId = activeCall
    ? (activeIsOutgoing ? activeCall.calleeId : activeCall.callerId)
    : '';
  const activePeerQuery = useQuery({
    queryKey: ['user', activePeerId],
    queryFn: () => profileApi.getUserById(activePeerId),
    enabled: Boolean(activePeerId),
    staleTime: 120_000,
  });
  const activePeerName = activePeerQuery.data?.name || activePeerQuery.data?.username || 'Nebron User';

  const handleJoinActiveCall = async () => {
    if (!activeCall) return;
    try {
      const store = useCallStore.getState();
      if (activeCall.state === 'ringing') {
        if (activeCall.calleeId === currentUserId) {
          store.setCallState({
            kind: 'incoming',
            callId: activeCall.id,
            callerId: activeCall.callerId,
            roomName: activeCall.roomName,
            mode: activeCall.mode || 'audio',
            isGroup: Boolean(activeCall.conversationId),
            conversationId: activeCall.conversationId || undefined,
            startedAt: activeCall.startedAt,
          });
        } else {
          store.setCallState({
            kind: 'outgoing',
            callId: activeCall.id,
            calleeId: activeCall.calleeId,
            roomName: activeCall.roomName,
            mode: activeCall.mode || 'audio',
            isGroup: Boolean(activeCall.conversationId),
            conversationId: activeCall.conversationId || undefined,
            startedAt: activeCall.startedAt,
          });
        }
        return;
      }
      const tokens = await voiceApi.refreshTokens(activeCall.id);
      store.setCallState({
        kind: 'active',
        callId: activeCall.id,
        roomName: activeCall.roomName,
        livekitUrl: tokens.livekitUrl,
        token: tokens.token,
        peerId: activePeerId || undefined,
        mode: activeCall.mode || 'audio',
        isGroup: Boolean(activeCall.conversationId),
        isCaller: activeIsOutgoing,
        conversationId: activeCall.conversationId || undefined,
        startedAt: activeCall.startedAt,
      });
    } catch {
      // Refresh active call state if it already ended
      void activeCallQuery.refetch();
      void callsQuery.refetch();
    }
  };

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
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Calls
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/(tabs)/chat' as never)}
          className="flex-row items-center gap-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-1.5 active:opacity-80"
        >
          <MessageSquare size={14} color={palette.onSurfaceVariant} />
          <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            Messages
          </Text>
        </Pressable>
      </View>

      {callsQuery.isLoading ? (
        <View className="px-4 pt-2">
          <CardListSkeleton count={5} />
        </View>
      ) : callsQuery.isError ? (
        <View className="flex-1 items-center justify-center px-6 gap-3">
          <Text style={{ color: palette.error }} className="text-sm font-medium">
            Failed to load call history.
          </Text>
          <Pressable
            onPress={() => void callsQuery.refetch()}
            className="rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-4 py-2 active:opacity-80"
          >
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Retry
            </Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={callsQuery.isRefetching}
              onRefresh={() => {
                void activeCallQuery.refetch();
                void callsQuery.refetch();
              }}
              tintColor={palette.onSurfaceVariant}
            />
          }
          ListHeaderComponent={
            activeCall ? (
              <Pressable
                onPress={() => void handleJoinActiveCall()}
                style={{ borderColor: shared.storyUnviewed }}
                className="mb-2 rounded-xl border bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3 active:opacity-85"
              >
                <View className="flex-row items-center gap-3 flex-1 min-w-0">
                  <Avatar uri={activePeerQuery.data?.avatarUrl} name={activePeerName} size="md" />
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
                      {activePeerName}
                    </Text>
                    <Text className="text-xs font-medium mt-0.5" style={{ color: shared.storyUnviewed }}>
                      {activeCall.state === 'ringing'
                        ? activeIsOutgoing
                          ? 'Outgoing call · Ringing…'
                          : 'Incoming call · Tap to answer'
                        : 'Active call · Tap to rejoin'}
                    </Text>
                  </View>
                </View>
                <View
                  style={{ backgroundColor: shared.storyUnviewed }}
                  className="rounded-full px-3.5 py-1.5"
                >
                  <Text className="text-xs font-semibold text-white">
                    {activeCall.state === 'ringing' && !activeIsOutgoing ? 'Answer' : 'Rejoin'}
                  </Text>
                </View>
              </Pressable>
            ) : null
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
          ListEmptyComponent={
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2.5">
              <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center">
                <Phone size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                No calls yet
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center leading-4">
                Start a real-time call with any contact directly from a 1:1 conversation.
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/chat' as never)}
                style={{ backgroundColor: shared.storyUnviewed }}
                className="mt-1 rounded-full px-4 py-2 active:opacity-85"
              >
                <Text className="text-xs font-semibold text-dark-on-primary">
                  Start a Conversation
                </Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <Text className="mt-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
