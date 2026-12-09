import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MobileWsClient, type WsStatus } from '@/lib/ws-client';
import { resolveLivekitWsUrl } from '@/lib/server-config';
import { useAuthStore } from '@/stores/auth-store';
import { useCallStore } from '@/stores/call-store';
import { useServerStore } from '@/stores/server-store';
import { useChatPrefsStore } from '@/stores/chat-store';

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
          queryClient.setQueryData(
            ['messages', convId],
            (old: { data?: any[]; hasMore?: boolean } | undefined) => {
              if (!old?.data) return old;
              if (old.data.some((m) => m.id === payload.message.id)) return old;
              return { ...old, data: [...old.data, payload.message] };
            }
          );
        }
        invalidateChat(payload);
      }
    );
    const offEdited = client.on('message.edited', invalidateChat);
    const offDeleted = client.on('message.deleted', invalidateChat);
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
      (p: { userId?: string; status?: string; online?: boolean }) => {
        if (p?.userId) {
          const isOnline = p.online ?? p.status === 'online';
          useChatPrefsStore.getState().setPresence(p.userId, isOnline);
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
      const lkUrl = resolveLivekitWsUrl(useServerStore.getState().config, payload.livekitUrl);
      store.setCallState({
        kind: 'active',
        callId: payload.callId,
        roomName: payload.roomName || (st.kind !== 'idle' ? st.roomName : `call-${payload.callId}`),
        livekitUrl: lkUrl,
        token: payload.callerToken,
        peerId: st.kind === 'outgoing' ? st.calleeId : undefined,
        mode: payload.mode === 'video' ? 'video' : st.kind !== 'idle' ? st.mode : 'audio',
        isGroup: typeof payload.isGroup === 'boolean' ? payload.isGroup : false,
        conversationId: payload.conversationId,
        startedAt: st.kind !== 'idle' ? st.startedAt : new Date().toISOString(),
      });
    });

    const handleCallTerminated = (payload: any) => {
      const store = useCallStore.getState();
      const st = store.callState;
      if (st.kind !== 'idle' && (!payload?.callId || st.callId === payload.callId)) {
        store.resetCall();
      }
      queryClient.invalidateQueries({ queryKey: ['call-history'] });
    };

    const offCallRejected = client.on('call.rejected', handleCallTerminated);
    const offCallEnded = client.on('call.ended', handleCallTerminated);
    const offCallCancelled = client.on('call.cancelled', handleCallTerminated);
    const offCallTimedOut = client.on('call.timed_out', handleCallTerminated);
    const offCallMissed = client.on('call.missed', handleCallTerminated);

    const offCallMode = client.on('call.mode_updated', (payload: any) => {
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
      (payload: { spaceId?: string; channelId?: string; afkChannelId?: string }) => {
        if (!payload?.spaceId || !payload?.channelId) return;
        queryClient.invalidateQueries({
          queryKey: ['space-voice-state', payload.spaceId, payload.channelId],
        });
        if (payload.afkChannelId) {
          queryClient.invalidateQueries({
            queryKey: ['space-voice-state', payload.spaceId, payload.afkChannelId],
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

  return { status, client };
}
