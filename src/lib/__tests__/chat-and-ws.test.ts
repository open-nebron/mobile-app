import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureApiClient } from '../api-client';
import { chatApi } from '../chat-api';
import { MobileWsClient } from '../ws-client';

describe('chatApi & MobileWsClient', () => {
  const serverConfig = {
    mode: 'direct' as const,
    gatewayUrl: 'http://localhost:8088',
    directHost: 'localhost',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists conversations, creates DM/group, and sends messages over HTTP', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/conversations?kind=all&limit=50')) {
        return new Response(JSON.stringify({ data: [{ id: 'c1', kind: 'direct' }] }), {
          status: 200,
        });
      }
      if (url.endsWith('/conversations/group')) {
        return new Response(JSON.stringify({ data: { id: 'g1' } }), { status: 201 });
      }
      if (url.endsWith('/conversations/c1/messages') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({ message: { id: 'm1', body: parsed.body } }),
          { status: 201 }
        );
      }
      return new Response(JSON.stringify({ data: { conversationId: 'c2' } }), { status: 201 });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const list = await chatApi.listConversations({ kind: 'all', limit: 50 });
    expect(list).toHaveLength(1);
    const group = await chatApi.createGroup('Team', ['u2']);
    expect(group.conversationId).toBe('g1');
    const sent = await chatApi.sendMessageHttp('c1', 'Hello team');
    expect(sent.message.body).toBe('Hello team');
  });

  it('queues frames until WS opens and emits incoming WS events', () => {
    const sentFrames: string[] = [];
    let mockSocket: any = null;

    const client = new MobileWsClient(
      () => serverConfig,
      (url: string) => {
        expect(url).toContain('ws://localhost:4003/ws?token=jwt-1');
        mockSocket = {
          readyState: 0,
          send: (raw: string) => sentFrames.push(raw),
          close: () => undefined,
        };
        return mockSocket;
      }
    );

    const received: string[] = [];
    client.on('message.new', (p) => received.push(p.id));

    client.connect('jwt-1');
    client.subscribeChannel('conv-1');
    expect(sentFrames).toHaveLength(0);

    mockSocket.readyState = 1;
    mockSocket.onopen();
    expect(sentFrames.some((f) => f.includes('channel.subscribe'))).toBe(true);

    mockSocket.onmessage({
      data: JSON.stringify({ type: 'message.new', payload: { id: 'msg-99' } }),
    });
    expect(received).toEqual(['msg-99']);
    client.disconnect();
  });
});
