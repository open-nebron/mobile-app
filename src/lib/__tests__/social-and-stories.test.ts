import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureApiClient } from '../api-client';
import { socialApi } from '../social-api';
import { storiesApi } from '../stories-api';
import { analyticsApi } from '../analytics-api';
import {
  detectTrailingSocialToken,
  replaceTrailingSocialToken,
  tokenizeSocialText,
} from '../social-tokens';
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

  it('tokenizes @mentions and #hashtags cleanly without mutating punctuation', () => {
    const segs = tokenizeSocialText('Hi @Alice.Dev, check #Nebron_2026!');
    expect(segs).toEqual([
      { type: 'text', text: 'Hi ' },
      { type: 'mention', text: '@Alice.Dev', username: 'alice.dev' },
      { type: 'text', text: ', check ' },
      { type: 'hashtag', text: '#Nebron_2026', tag: 'nebron_2026' },
      { type: 'text', text: '!' },
    ]);
  });

  it('supports followed-tags feed, editPost, undo feedback, report, and impression beacon', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method || 'GET',
        body: init?.body ? String(init.body) : undefined,
      });
      return new Response(JSON.stringify({ data: [], hasMore: false, reportId: 'r1', status: 'pending' }), {
        status: 200,
      });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await socialApi.getFeed({ limit: 15, includeFollowedTags: true });
    await socialApi.editPost('p9', { body: 'Edited text', removeImage: true });
    await socialApi.deleteFeedFeedback('content', 'p9');
    await socialApi.createReport({ targetType: 'post', targetId: 'p9', reason: 'spam' });
    await analyticsApi.recordImpression({
      contentType: 'post',
      contentId: 'p9',
      source: 'recommendations',
    });

    expect(calls.some((c) => c.url.endsWith(':4002/feed?limit=15&includeFollowedTags=true'))).toBe(true);
    expect(calls.some((c) => c.method === 'PATCH' && c.url.endsWith(':4002/posts/p9'))).toBe(true);
    expect(
      calls.some(
        (c) =>
          c.method === 'DELETE' &&
          c.url.endsWith(':4006/recommendations/feedback/content/p9')
      )
    ).toBe(true);
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(':4002/reports'))).toBe(true);
    expect(
      calls.some((c) => c.method === 'POST' && c.url.endsWith(':4002/analytics/impression'))
    ).toBe(true);
  });

  it('detects and replaces trailing @mention and #hashtag composer tokens', () => {
    expect(detectTrailingSocialToken('Hello @ali')).toEqual({
      trigger: '@',
      query: 'ali',
      startIndex: 6,
    });
    expect(detectTrailingSocialToken('Check #neb')).toEqual({
      trigger: '#',
      query: 'neb',
      startIndex: 6,
    });
    expect(replaceTrailingSocialToken('Hello @ali', 'alice_dev')).toBe('Hello @alice_dev ');
    expect(replaceTrailingSocialToken('Check #neb', 'nebron')).toBe('Check #nebron ');
  });

  it('calls Web-parity story viewers, nested comments, saved comments, and similar endpoints', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), method: init?.method || 'GET' });
      return new Response(JSON.stringify({ viewers: [], viewerCount: 0, reactions: [], data: [] }), {
        status: 200,
      });
    });

    configureApiClient({
      getAccessToken: () => 'tok',
      getRefreshToken: () => null,
      setTokens: () => undefined,
      onUnauthorized: () => undefined,
      getServerConfig: () => serverConfig,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await storiesApi.getStoryViewers('s1');
    await socialApi.getCommentReplies('c1', { limit: 10 });
    await socialApi.editComment('c1', 'Updated comment');
    await socialApi.pinComment('p1', 'c1');
    await socialApi.saveComment('c1');
    await socialApi.addCommentReaction('c1', '❤️');
    await socialApi.getSavedComments(25);
    await socialApi.getSimilarContent('post', 'p1', 6);

    expect(calls.some((c) => c.url.endsWith(':4002/stories/s1/viewers'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith(':4002/comments/c1/replies?limit=10'))).toBe(true);
    expect(calls.some((c) => c.method === 'PATCH' && c.url.endsWith(':4002/comments/c1'))).toBe(true);
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(':4002/posts/p1/comments/c1/pin'))).toBe(true);
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(':4002/comments/c1/save'))).toBe(true);
    expect(calls.some((c) => c.method === 'PUT' && c.url.includes(':4002/comments/c1/reactions/'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith(':4002/users/me/saved/comments?limit=25'))).toBe(true);
    expect(calls.some((c) => c.url.includes(':4006/recommendations/similar-content?contentType=post&contentId=p1'))).toBe(true);
  });

  it('uses XMLHttpRequest when available with default fetch for RN multipart upload', async () => {
    const opened: Array<{ method: string; url: string }> = [];
    class MockXhr {
      status = 204;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      open(method: string, url: string) {
        opened.push({ method, url });
      }
      send() {
        this.onload?.();
      }
    }
    const prevXhr = globalThis.XMLHttpRequest;
    globalThis.XMLHttpRequest = MockXhr as unknown as typeof XMLHttpRequest;
    try {
      await uploadPresignedAsset(
        {
          uploadUrl: 'http://localhost:9000/nebron-media',
          objectKey: 'stories/1.jpg',
          fields: { key: 'stories/1.jpg' },
        },
        { uri: 'file:///local/story.jpg', name: 'story.jpg', mimeType: 'image/jpg' },
        {
          mode: 'gateway',
          gatewayUrl: 'https://sons-florists-toys-pair.trycloudflare.com',
          directHost: 'localhost',
        }
      );
      expect(opened).toEqual([
        {
          method: 'POST',
          url: 'https://sons-florists-toys-pair.trycloudflare.com/nebron-media',
        },
      ]);
    } finally {
      globalThis.XMLHttpRequest = prevXhr;
    }
  });
});
