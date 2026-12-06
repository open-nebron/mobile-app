import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MobileWsClient, type WsStatus } from '@/lib/ws-client';
import { useAuthStore } from '@/stores/auth-store';
import { useServerStore } from '@/stores/server-store';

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
  const authStatus = useAuthStore((s) => s.status);
  const client = React.useMemo(() => getWsClient(), []);
  const [status, setStatus] = React.useState<WsStatus>(client.getStatus());

  React.useEffect(() => {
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
    const offReactionAdd = client.on('reaction.added', invalidateChat);
    const offReactionRemove = client.on('reaction.removed', invalidateChat);

    return () => {
      offStatus();
      offNew();
      offEdited();
      offDeleted();
      offReactionAdd();
      offReactionRemove();
    };
  }, [client, queryClient]);

  React.useEffect(() => {
    if (authStatus === 'authenticated' && accessToken) {
      client.connect(accessToken);
    } else if (authStatus === 'unauthenticated') {
      client.disconnect();
    }
  }, [authStatus, accessToken, client]);

  return { status, client };
}
