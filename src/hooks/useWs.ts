import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MobileWsClient, type WsStatus } from '@/lib/ws-client';
import { useAuthStore } from '@/stores/auth-store';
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
    const invalidateChat = (payload?: { conversationId?: string }) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({
          queryKey: ['messages', payload.conversationId],
        });
      }
    };

    const offNew = client.on('message.new', invalidateChat);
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
