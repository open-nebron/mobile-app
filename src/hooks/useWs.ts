import * as React from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { MobileWsClient, type WsStatus } from '@/lib/ws-client';
import { chatApi } from '@/lib/chat-api';
import { deleteLocalCachedMedia, getRegisteredMobileMediaKey } from '@/lib/chat-media';
import { voiceApi } from '@/lib/voice-api';
import { resolveLivekitWsUrl } from '@/lib/server-config';
import { useAuthStore } from '@/stores/auth-store';
import { useCallStore } from '@/stores/call-store';
import { useServerStore } from '@/stores/server-store';
import { useChatPrefsStore, type PresenceStateValue } from '@/stores/chat-store';

let sharedClient: MobileWsClient | null = null;

export function getWsClient(): MobileWsClient {
  if (!sharedClient) {
    sharedClient = new MobileWsClient(() => useServerStore.getState().config);
  }
  return sharedClient;
}

export function useWsConnection(): { status: WsStatus; client: MobileWsClient } {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const authStatus = useAuthStore((s) => s.status);
  const client = React.useMemo(() => getWsClient(), []);
  const [status, setStatus] = React.useState<WsStatus>(client.getStatus());

  React.useEffect(() => {
    useChatPrefsStore.getState().hydrate().catch(() => undefined);

    const offStatus = client.on('status', (s: WsStatus) => setStatus(s));
    const resolveConvId = (payload?: {
      conversationId?: string;
      message?: { conversationId?: string };
    }) => payload?.conversationId || payload?.message?.conversationId;

    const invalidateChat = (payload?: {
      conversationId?: string;
      message?: { conversationId?: string };
    }) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      const convId = resolveConvId(payload);
      if (convId) {
        queryClient.invalidateQueries({
          queryKey: ['messages', convId],
        });
      } else {
        queryClient.invalidateQueries({ queryKey: ['messages'] });
      }
    };

    const offNew = client.on(
      'message.new',
      (payload?: { conversationId?: string; ephemeral?: boolean; message?: any }) => {
        const convId = resolveConvId(payload);
        const isEphemeral = Boolean(payload?.ephemeral || payload?.message?.ephemeral);
        if (isEphemeral && convId && payload?.message?.id) {
          useChatPrefsStore.getState().addEphemeralMessage(convId, {
            ...payload.message,
            ephemeral: true,
          });
          return;
        }
        if (convId && payload?.message?.id) {
          let merged = false;
          queryClient.setQueryData(
            ['messages', convId],
            (old: { data?: any[]; hasMore?: boolean } | undefined) => {
              if (!old?.data) return old;
              merged = true;
              if (old.data.some((m) => m.id === payload.message.id)) return old;
              return { ...old, data: [...old.data, payload.message] };
            }
          );
          queryClient.setQueriesData(
            { queryKey: ['conversations'] },
            (old: any) =>
              Array.isArray(old)
                ? old.map((c: any) =>
                    c.id === convId
                      ? {
                          ...c,
                          lastMessageAt: payload.message.createdAt || c.lastMessageAt,
                          lastMessage: {
                            id: payload.message.id,
                            body: payload.message.body ?? '',
                            senderId: payload.message.senderId,
                            createdAt: payload.message.createdAt,
                            ...(payload.message.encrypted ? { encrypted: true } : {}),
                          },
                        }
                      : c
                  )
                : old
          );
          queryClient.invalidateQueries({ queryKey: ['conversations'] });
          if (merged) return;
        }
        invalidateChat(payload);
      }
    );
    const offEdited = client.on('message.edited', invalidateChat);
    const offDeleted = client.on(
      'message.deleted',
      (payload?: { conversationId?: string; messageId?: string }) => {
        if (payload?.messageId) {
          const fileKey = getRegisteredMobileMediaKey(payload.messageId);
          if (fileKey) {
            void deleteLocalCachedMedia(fileKey);
          } else if (payload.conversationId) {
            const cached = queryClient.getQueryData<{ data?: Array<{ id?: string; fileKey?: string | null }> }>([
              'messages',
              payload.conversationId,
            ]);
            const match = cached?.data?.find((m) => m.id === payload.messageId);
            if (match?.fileKey) {
              void deleteLocalCachedMedia(match.fileKey);
            }
          }
        }
        invalidateChat(payload);
      }
    );
    const offRead = client.on(
      'message.read',
      (payload?: { conversationId?: string; userId?: string; messageId?: string }) => {
        if (
          payload?.conversationId &&
          payload?.messageId &&
          payload.userId &&
          payload.userId !== currentUserId
        ) {
          useChatPrefsStore
            .getState()
            .setPeerReadMessage(payload.conversationId, payload.messageId);
        }
        invalidateChat(payload);
      }
    );
    const offTypingUpdate = client.on(
      'typing.update',
      (p?: { conversationId?: string; userId?: string; typing?: boolean }) => {
        if (p?.conversationId && p.userId && p.userId !== currentUserId) {
          useChatPrefsStore.getState().setTyping(p.conversationId, p.userId, Boolean(p.typing));
        }
      }
    );
    const offTypingStart = client.on(
      'typing.start',
      (p?: { conversationId?: string; userId?: string }) => {
        if (p?.conversationId && p.userId && p.userId !== currentUserId) {
          useChatPrefsStore.getState().setTyping(p.conversationId, p.userId, true);
        }
      }
    );
    const offTypingStop = client.on(
      'typing.stop',
      (p?: { conversationId?: string; userId?: string }) => {
        if (p?.conversationId && p.userId) {
          useChatPrefsStore.getState().setTyping(p.conversationId, p.userId, false);
        }
      }
    );
    const offReactionAdd = client.on('reaction.added', invalidateChat);
    const offReactionRemove = client.on('reaction.removed', invalidateChat);
    const offStarred = client.on('message.starred', () => {
      queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
    });
    const offUnstarred = client.on('message.unstarred', () => {
      queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
    });
    const offConvUpdated = client.on('conversation.updated', () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    });
    const offPresence = client.on(
      'presence.update',
      (p: { userId?: string; status?: string; state?: PresenceStateValue; online?: boolean }) => {
        if (p?.userId) {
          const isOnline = p.online ?? p.status === 'online';
          useChatPrefsStore.getState().setPresence(p.userId, isOnline, p.state);
        }
      }
    );

    const offCallRinging = client.on('call.ringing', (payload: any) => {
      if (!payload?.callId || !payload?.callerId) return;
      const store = useCallStore.getState();
      if (store.callState.kind !== 'idle') return;
      store.setCallState({
        kind: 'incoming',
        callId: payload.callId,
        callerId: payload.callerId,
        roomName: payload.roomName || `call-${payload.callId}`,
        mode: payload.mode === 'video' ? 'video' : 'audio',
        isGroup: Boolean(payload.isGroup),
        conversationId: payload.conversationId,
        startedAt: payload.startedAt || new Date().toISOString(),
      });
    });

    const offCallAccepted = client.on('call.accepted', (payload: any) => {
      if (!payload?.callId || !payload?.callerToken) return;
      const store = useCallStore.getState();
      const st = store.callState;
      if (st.kind === 'active' && st.callId === payload.callId) return;
      // Only connect on the device that actually initiated the outgoing call
      if (st.kind !== 'outgoing' || st.callId !== payload.callId) return;
      if (store.activeVoice) {
        void store.leaveSpaceVoice();
      }
      const lkUrl = resolveLivekitWsUrl(useServerStore.getState().config, payload.livekitUrl);
      store.setCallState({
        kind: 'active',
        callId: payload.callId,
        roomName: payload.roomName || st.roomName,
        livekitUrl: lkUrl,
        token: payload.callerToken,
        peerId: st.calleeId,
        mode: payload.mode === 'video' ? 'video' : st.mode,
        isGroup: typeof payload.isGroup === 'boolean' ? payload.isGroup : false,
        isCaller: true,
        conversationId: payload.conversationId,
        startedAt: st.startedAt,
      });
    });

    // Dismiss ringing on this device when answered elsewhere (web/desktop)
    const offCallConnected = client.on('call.connected', (payload: any) => {
      const store = useCallStore.getState();
      const st = store.callState;
      if (st.kind === 'incoming' && (!payload?.callId || st.callId === payload.callId)) {
        store.resetCall();
      }
    });

    const handleCallTerminated = (payload: any) => {
      const store = useCallStore.getState();
      const st = store.callState;
      if (st.kind !== 'idle' && (!payload?.callId || st.callId === payload.callId)) {
        store.resetCall();
      }
      queryClient.invalidateQueries({ queryKey: ['call-history'] });
      queryClient.invalidateQueries({ queryKey: ['active-call'] });
    };

    const offCallRejected = client.on('call.rejected', handleCallTerminated);
    const offCallEnded = client.on('call.ended', handleCallTerminated);
    const offCallCancelled = client.on('call.cancelled', handleCallTerminated);
    const offCallTimedOut = client.on('call.timed_out', handleCallTerminated);
    const offCallMissed = client.on('call.missed', handleCallTerminated);

    const offCallMode = client.on('call.mode_changed', (payload: any) => {
      if (!payload?.callId || !payload?.mode) return;
      const store = useCallStore.getState();
      const st = store.callState;
      if (st.kind === 'active' && st.callId === payload.callId) {
        store.setCallState({
          ...st,
          mode: payload.mode === 'video' ? 'video' : 'audio',
        });
      }
    });

    const offNotificationCreated = client.on('notification.created', () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    });

    const offSpaceVoiceState = client.on(
      'space.voice_state',
      (payload: {
        spaceId?: string;
        channelId?: string;
        action?: string;
        userId?: string;
        afkChannelId?: string;
        serverMuted?: boolean;
        serverDeafened?: boolean;
      }) => {
        if (!payload?.spaceId || !payload?.channelId) return;
        queryClient.invalidateQueries({
          queryKey: ['space-voice-state', payload.spaceId, payload.channelId],
        });
        if (payload.afkChannelId) {
          queryClient.invalidateQueries({
            queryKey: ['space-voice-state', payload.spaceId, payload.afkChannelId],
          });
        }

        const myId = useAuthStore.getState().user?.userId || currentUserId;
        const activeVoice = useCallStore.getState().activeVoice;
        if (!myId || payload.userId !== myId || !activeVoice || activeVoice.spaceId !== payload.spaceId) {
          return;
        }

        if (
          payload.action === 'updated' &&
          (payload.serverMuted !== undefined || payload.serverDeafened !== undefined)
        ) {
          useCallStore.getState().updateActiveVoiceModeration({
            serverMuted: payload.serverMuted,
            serverDeafened: payload.serverDeafened,
          });
        } else if (payload.action === 'moved_afk' && payload.afkChannelId) {
          void useCallStore
            .getState()
            .joinSpaceVoice({
              spaceId: payload.spaceId,
              spaceName: activeVoice.spaceName,
              channelId: payload.afkChannelId,
              channelName: 'AFK',
            })
            .catch(() => {
              // Retry via reconnect handler rather than forcibly dropping on transient network glitch
              void useCallStore.getState().reconnectSpaceVoice();
            });
        }
      }
    );

    return () => {
      offStatus();
      offNew();
      offEdited();
      offDeleted();
      offRead();
      offTypingUpdate();
      offTypingStart();
      offTypingStop();
      offReactionAdd();
      offReactionRemove();
      offStarred();
      offUnstarred();
      offConvUpdated();
      offPresence();
      offCallRinging();
      offCallAccepted();
      offCallRejected();
      offCallEnded();
      offCallCancelled();
      offCallTimedOut();
      offCallMissed();
      offCallConnected();
      offCallMode();
      offNotificationCreated();
      offSpaceVoiceState();
    };
  }, [client, currentUserId, queryClient]);

  React.useEffect(() => {
    if (authStatus === 'authenticated' && accessToken) {
      client.connect(accessToken);
    } else if (authStatus === 'unauthenticated') {
      client.disconnect();
    }
  }, [authStatus, accessToken, client]);

  // STAGE PRES-3: AppState sync (active/away) + 2-minute presence heartbeat
  React.useEffect(() => {
    if (authStatus !== 'authenticated' || !currentUserId || status !== 'connected') {
      return;
    }

    let cancelled = false;
    let deviceId = 'mobile-default';

    const resolveDeviceId = async () => {
      try {
        const stored = await AsyncStorage.getItem('nebron.device_id.v1');
        if (stored) return stored;
        const generated = `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        await AsyncStorage.setItem('nebron.device_id.v1', generated);
        return generated;
      } catch {
        return 'mobile-default';
      }
    };

    const syncAppState = (appState: string) => {
      const nextState: 'active' | 'away' = appState === 'active' ? 'active' : 'away';
      client.sendFrame('presence.update', { state: nextState, deviceId });
      const store = useChatPrefsStore.getState();
      if (!store.myPresenceOverride) {
        store.setMyPresenceState(nextState);
      }
    };

    void resolveDeviceId().then((id) => {
      if (cancelled) return;
      deviceId = id;
      syncAppState(AppState.currentState || 'active');
    });

    void chatApi
      .getPresence(currentUserId)
      .then((res) => {
        if (cancelled) return;
        const store = useChatPrefsStore.getState();
        const ov = res?.override;
        if (ov === 'active' || ov === 'away' || ov === 'focus' || ov === 'hidden') {
          store.setMyPresenceOverride(ov);
          store.setMyPresenceState(ov);
        } else {
          store.setMyPresenceOverride(null);
          if (
            res?.state === 'active' ||
            res?.state === 'away' ||
            res?.state === 'focus' ||
            res?.state === 'hidden'
          ) {
            store.setMyPresenceState(res.state);
          }
        }
      })
      .catch(() => undefined);

    const recoverActiveCall = () => {
      if (!currentUserId) return;
      void voiceApi
        .getActiveCall()
        .then(async (res) => {
          if (cancelled || !res?.call) return;
          const active = res.call;
          const store = useCallStore.getState();
          if (store.callState.kind !== 'idle') return;
          if (active.state === 'ringing') {
            if (active.calleeId === currentUserId) {
              store.setCallState({
                kind: 'incoming',
                callId: active.id,
                callerId: active.callerId,
                roomName: active.roomName,
                mode: active.mode || 'audio',
                isGroup: Boolean(active.conversationId),
                conversationId: active.conversationId || undefined,
                startedAt: active.startedAt,
              });
            } else if (active.callerId === currentUserId) {
              store.setCallState({
                kind: 'outgoing',
                callId: active.id,
                calleeId: active.calleeId,
                roomName: active.roomName,
                mode: active.mode || 'audio',
                isGroup: Boolean(active.conversationId),
                conversationId: active.conversationId || undefined,
                startedAt: active.startedAt,
              });
            }
          } else if (active.state === 'accepted') {
            const isGroup = Boolean(active.conversationId);
            const isCaller = active.callerId === currentUserId;
            const peerId = isCaller ? active.calleeId : active.callerId;
            const tokens = await voiceApi.refreshTokens(active.id).catch(() => null);
            if (cancelled || !tokens) return;
            store.setCallState({
              kind: 'active',
              callId: active.id,
              roomName: active.roomName,
              livekitUrl: resolveLivekitWsUrl(useServerStore.getState().config, tokens.livekitUrl),
              token: tokens.token,
              peerId: peerId || undefined,
              mode: active.mode || 'audio',
              isGroup,
              isCaller,
              conversationId: active.conversationId || undefined,
              startedAt: active.startedAt,
            });
          }
          queryClient.invalidateQueries({ queryKey: ['active-call'] });
        })
        .catch(() => undefined);
    };

    recoverActiveCall();

    const sub = AppState.addEventListener('change', (nextAppState) => {
      syncAppState(nextAppState);
      if (nextAppState === 'active') {
        recoverActiveCall();
      }
    });

    const heartbeatTimer = setInterval(() => {
      client.sendFrame('presence.heartbeat', { deviceId });
    }, 2 * 60 * 1000);

    return () => {
      cancelled = true;
      sub.remove();
      clearInterval(heartbeatTimer);
    };
  }, [authStatus, currentUserId, status, client]);

  return { status, client };
}
