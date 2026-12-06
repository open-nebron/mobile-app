import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureApiClient } from '../api-client';
import { exploreApi } from '../explore-api';
import { reelsApi } from '../reels-api';

describe('exploreApi & reelsApi', () => {
  const serverConfig = {
    mode: 'direct' as const,
    gatewayUrl: 'http://localhost:8088',
    directHost: 'localhost',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches trending, search, and incoming follow requests', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('/explore/trending')) {
        return new Response(JSON.stringify({ items: [{ id: 'p1' }] }), { status: 200 });
      }
      if (url.includes('/search/social')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (url.includes('/users/me/follow-requests')) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      return new Response(null, { status: 204 });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const trending = await exploreApi.getTrending({ type: 'posts', period: '7d', limit: 10 });
    expect(trending.items).toHaveLength(1);
    await exploreApi.searchSocial({ q: 'nebron', type: 'posts' });
    await exploreApi.listIncomingRequests(20);
    await exploreApi.approveFollowRequest('req-1');
    expect(urls.some((u) => u.includes('/search/social?q=nebron'))).toBe(true);
    expect(urls.some((u) => u.includes('/follow-requests/req-1/approve'))).toBe(true);
  });

  it('fetches reels feed, likes, and views cleanly', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/like')) {
        return new Response(JSON.stringify({ liked: true, likeCount: 5 }), { status: 200 });
      }
      if (url.endsWith('/view')) {
        return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ items: [{ id: 'r1', caption: 'Test reel' }], nextCursor: null }),
        { status: 200 }
      );
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const feed = await reelsApi.getFeedReels();
    expect(feed.items[0].id).toBe('r1');
    const liked = await reelsApi.likeReel('r1');
    expect(liked.likeCount).toBe(5);
    await reelsApi.recordView('r1');
  });
});
