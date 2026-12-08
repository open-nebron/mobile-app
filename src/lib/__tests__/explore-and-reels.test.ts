import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureApiClient } from '../api-client';
import { exploreApi } from '../explore-api';
import { reelsApi } from '../reels-api';
import { buildReelRoute, findReelInLists, mergeReelsWithTarget } from '../reels-utils';
import { socialApi } from '../social-api';
import { spacesApi } from '../spaces-api';
import type { ReelItem } from '@/types';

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

  it('supports space discovery, join request, hashtag follow, and recommended users', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method || 'GET' });
      if (url.includes('/spaces/discover')) {
        return new Response(
          JSON.stringify({ data: [{ id: 's1', name: 'Public Hub', joined: false }], hasMore: false }),
          { status: 200 }
        );
      }
      if (url.includes('/request-join')) {
        return new Response(JSON.stringify({ status: 'joined', joined: true, alreadyMember: false }), {
          status: 200,
        });
      }
      if (url.includes('/recommendations/users')) {
        return new Response(JSON.stringify({ users: [{ userId: 'u9', username: 'neo' }] }), {
          status: 200,
        });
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

    const spaces = await spacesApi.discoverSpaces({ q: 'hub', limit: 8 });
    expect(spaces.data[0].id).toBe('s1');
    const join = await spacesApi.requestJoinSpace('s1');
    expect(join.joined).toBe(true);
    await socialApi.followHashtag('#Nebron');
    await socialApi.unfollowHashtag('Nebron');
    const recs = await socialApi.getRecommendedUsers(10);
    expect(recs.users[0].username).toBe('neo');

    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/hashtags/nebron/follow'))).toBe(true);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/hashtags/nebron/follow'))).toBe(true);
  });

  it('supports shareReel and deleteReel endpoints cleanly', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), method: init?.method || 'GET' });
      return new Response(JSON.stringify({ shareCount: 3 }), { status: 200 });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await reelsApi.getReelById('reel-10');
    await reelsApi.shareReel('reel-10');
    await reelsApi.deleteReel('reel-10');

    expect(calls.some((c) => c.method === 'GET' && c.url.endsWith(':4002/reels/reel-10'))).toBe(
      true
    );
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(':4002/share'))).toBe(true);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith(':4002/reels/reel-10'))).toBe(
      true
    );
  });

  it('builds exact reel routes and merges target + user reels ahead of general feed without duplicates', () => {
    const mk = (id: string, authorId = 'u1'): ReelItem => ({
      id,
      authorId,
      caption: id,
      videoUrl: `https://cdn.example/${id}.mp4`,
      thumbnailUrl: null,
      duration: 10,
      viewCount: 0,
      likeCount: 0,
      commentCount: 0,
      saveCount: 0,
      shareCount: 0,
      likedByMe: false,
      savedByViewer: false,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
      author: {
        userId: authorId,
        username: authorId,
        name: authorId,
        avatarUrl: null,
        verified: false,
        isFollowing: false,
      },
    });

    const route = buildReelRoute('r2', 'u1');
    expect(route.pathname).toBe('/(tabs)/reels');
    expect(route.params.reelId).toBe('r2');
    expect(route.params.userId).toBe('u1');
    expect(route.params.openAt).toBeTruthy();

    const r1 = mk('r1', 'u1');
    const r2 = mk('r2', 'u1');
    const r3 = mk('r3', 'u1');
    const oldOther = mk('old-1', 'u2');

    expect(findReelInLists('r2', [r1, r2], [oldOther])?.id).toBe('r2');

    const merged = mergeReelsWithTarget({
      targetReel: r2,
      userReels: [r1, r2, r3],
      feedReels: [oldOther, r2, r1],
      hiddenIds: new Set(['hidden-1']),
    });
    expect(merged.map((r) => r.id)).toEqual(['r2', 'r3', 'r1', 'old-1']);
  });
});
