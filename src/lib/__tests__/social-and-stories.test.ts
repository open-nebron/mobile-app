import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureApiClient } from '../api-client';
import { socialApi } from '../social-api';
import { storiesApi } from '../stories-api';
import { normalizeAssetMime, uploadPresignedAsset } from '../upload-helper';

describe('socialApi, storiesApi, and upload helper', () => {
  const serverConfig = {
    mode: 'direct' as const,
    gatewayUrl: 'http://localhost:8088',
    directHost: 'localhost',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes mime types cleanly for mobile assets', () => {
    expect(normalizeAssetMime({ uri: 'file:///clip.mp4', mimeType: 'application/mp4' })).toBe(
      'video/mp4'
    );
    expect(normalizeAssetMime({ uri: 'file:///photo.png' })).toBe('image/png');
    expect(normalizeAssetMime({ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' })).toBe(
      'image/jpeg'
    );
  });

  it('uploads presigned POST assets to normalized storage URL', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('http://localhost:9000/nebron-media');
      expect(init?.method).toBe('POST');
      return new Response(null, { status: 204 });
    });

    await uploadPresignedAsset(
      {
        uploadUrl: 'http://127.0.0.1:9000/nebron-media',
        objectKey: 'posts/1.jpg',
        fields: { key: 'posts/1.jpg' },
      },
      { uri: 'file:///local/photo.jpg', name: 'photo.jpg', mimeType: 'image/jpeg' },
      serverConfig,
      fetchMock as unknown as typeof fetch
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('calls feed, post creation, reactions, and stories endpoints accurately', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/feed')) {
        return new Response(JSON.stringify({ data: [{ id: 'p1', body: 'Hello' }], hasMore: false }), {
          status: 200,
        });
      }
      if (url.includes('/stories')) {
        return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      }
      if (url.includes('/posts/p1/like')) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ id: 'p2', body: 'New post' }), { status: 201 });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const feed = await socialApi.getFeed({ limit: 10 });
    expect(feed.data).toHaveLength(1);
    await socialApi.likePost('p1');
    const created = await socialApi.createPost({ body: 'New post' });
    expect(created.id).toBe('p2');
    const stories = await storiesApi.getStories();
    expect(stories.groups).toEqual([]);
    expect(calls.some((c) => c.endsWith(':4002/feed?limit=10'))).toBe(true);
  });

  it('unwraps RecommendationFeedItem wrappers into flat Post cards for For You feed', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              contentType: 'post',
              score: 0.9,
              reason: 'trending',
              reasonLabel: 'Trending',
              content: {
                id: 'post-42',
                body: 'Real post text',
                likeCount: 5,
                commentCount: 2,
                likedByViewer: true,
                createdAt: '2026-12-06T00:00:00Z',
                author: { userId: 'u1', username: 'alice', name: 'Alice', avatarUrl: null },
              },
            },
            {
              contentType: 'reel',
              score: 0.8,
              reason: 'discovery',
              content: {
                id: 'reel-7',
                caption: 'Real reel caption',
                thumbnailUrl: '/nebron-media/thumb.jpg',
                videoUrl: '/nebron-media/reel.mp4',
                likedByMe: true,
                likeCount: 11,
                commentCount: 1,
                createdAt: '2026-12-06T00:00:00Z',
                author: { userId: 'u2', username: 'bob', name: 'Bob', avatarUrl: null },
              },
            },
          ],
          hasMore: true,
          cursor: 'cur-1',
          isColdStart: false,
        }),
        { status: 200 }
      )
    );

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const rec = await socialApi.getRecommendedFeed(undefined, 20);
    expect(rec.data).toHaveLength(2);
    expect(rec.data[0].id).toBe('post-42');
    expect(rec.data[0].body).toBe('Real post text');
    expect(rec.data[0].author.username).toBe('alice');
    expect(rec.data[0].reasonLabel).toBe('Trending');
    expect(rec.data[1].id).toBe('reel-7');
    expect(rec.data[1].contentType).toBe('reel');
    expect(rec.data[1].body).toBe('Real reel caption');
    expect(rec.data[1].likedByViewer).toBe(true);
    expect(rec.data[1].imageUrl).toBe('http://localhost:9000/nebron-media/thumb.jpg');
  });
});
