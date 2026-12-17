import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureApiClient } from '../api-client';
import { chatApi } from '../chat-api';
import {
  extractFirstUrl,
  extractGroupInviteCode,
  formatConversationSnippet,
  formatMessagePreview,
  parseLocationMessageBody,
  parseStickerMessageBody,
  replaceEmojiShortcodes,
  sortConversations,
  stripChatMarkdown,
} from '../chat-markdown';
import { MobileWsClient } from '../ws-client';
import type { Conversation } from '@/types/chat';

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

  it('calls fixed reaction, pinned, mentions, starred, search, and forward REST endpoints', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method, body: init?.body ? String(init.body) : undefined });
      if (url.includes('/reactions/')) {
        return new Response(JSON.stringify({ data: { reactions: [] } }), { status: 200 });
      }
      if (url.includes('/messages/pinned')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.endsWith('/conversations/c1/messages') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body));
        expect(parsed.clientId).toBeUndefined();
        return new Response(JSON.stringify({ message: { id: 'm2', body: parsed.body } }), {
          status: 201,
        });
      }
      return new Response(JSON.stringify({ data: [], hasMore: false }), { status: 200 });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await chatApi.addReaction('c1', 'm1', '❤️');
    await chatApi.removeReaction('c1', 'm1', '❤️');
    await chatApi.listPinnedMessages('c1');
    await chatApi.sendMessageHttp('c1', 'hi', {
      clientId: 'client-123',
      encryptionFallback: 'encrypt_error',
    });
    await chatApi.searchMessages('hello');
    await chatApi.listMentions();
    await chatApi.listStarred();

    expect(calls.some((c) => c.method === 'PUT' && c.url.includes('/reactions/%E2%9D%A4%EF%B8%8F'))).toBe(true);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.includes('/reactions/%E2%9D%A4%EF%B8%8F'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/conversations/c1/messages/pinned?limit=30'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/search/messages?q=hello'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/users/me/mentions'))).toBe(true);
    expect(calls.some((c) => c.url.includes('/starred'))).toBe(true);
  });

  it('parses markdown, shortcodes, stickers, locations, invite codes, and conversation sort', () => {
    expect(replaceEmojiShortcodes('Hello :fire: :heart:')).toBe('Hello 🔥 ❤️');
    expect(stripChatMarkdown('> **Bold** `code` :fire:')).toBe('Bold code 🔥');
    expect(extractFirstUrl('Check https://nebron.app/chat?a=1.')).toBe('https://nebron.app/chat?a=1');
    expect(extractGroupInviteCode('https://nebron.app/join/abcXYZ99')).toBe('abcXYZ99');
    expect(
      parseStickerMessageBody(JSON.stringify({ stickerId: 's1', fileUrl: '/nebron-media/s1.webp' }))?.stickerId
    ).toBe('s1');
    expect(
      parseLocationMessageBody(JSON.stringify({ shareId: 'loc1', lat: 12.34, lng: 56.78, label: 'Cafe' }))?.label
    ).toBe('Cafe');

    const convs: Conversation[] = [
      { id: 'c1', kind: 'direct', unreadCount: 0, lastMessage: null, lastMessageAt: '2026-12-01T10:00:00Z' },
      { id: 'c2', kind: 'direct', unreadCount: 0, lastMessage: { id: 'm1', body: '{"stickerId":"s1","fileUrl":"x"}', senderId: 'u1', createdAt: '' }, lastMessageAt: '2026-12-01T09:00:00Z' },
      { id: 'c3', kind: 'group', unreadCount: 2, lastMessage: null, lastMessageAt: '2026-12-01T08:00:00Z' },
    ];
    expect(formatConversationSnippet(convs[1])).toBe('[Sticker]');
    expect(
      formatMessagePreview(
        JSON.stringify({ stickerId: 's1', fileUrl: '/nebron-media/s1.webp', name: 'partycat' })
      )
    ).toBe('[Sticker] :partycat:');
    const sorted = sortConversations(convs, ['c2'], []);
    expect(sorted.map((c) => c.id)).toEqual(['c3', 'c2', 'c1']);
  });
});
