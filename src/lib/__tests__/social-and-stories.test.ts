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
});
