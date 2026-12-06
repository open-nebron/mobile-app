import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ApiError,
  PrivateAccountError,
  apiRequest,
  configureApiClient,
  parseJwtExpiryMs,
} from '../api-client';
import type { ServerConfig } from '../server-config';

function encodeBase64Url(str: string): string {
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeJwt(expOffsetSeconds: number): string {
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = encodeBase64Url(JSON.stringify({ sub: 'u-1', exp }));
  return `${header}.${payload}.sig`;
}

describe('api-client', () => {
  const serverConfig: ServerConfig = {
    mode: 'direct',
    gatewayUrl: 'http://localhost:8088',
    directHost: 'localhost',
  };

  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let onUnauthorized = vi.fn();

  beforeEach(() => {
    accessToken = makeJwt(3600);
    refreshToken = 'rt-valid-1';
    onUnauthorized = vi.fn();
  });

  it('parses JWT expiration milliseconds accurately', () => {
    const token = makeJwt(120);
    const exp = parseJwtExpiryMs(token);
    expect(exp).not.toBeNull();
    expect(exp! - Date.now()).toBeGreaterThan(100_000);
    expect(parseJwtExpiryMs('bad-token')).toBeNull();
  });

  it('attaches Bearer token and retries once on 401 via single-flight refresh', async () => {
    const freshJwt = makeJwt(7200);
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            accessToken: freshJwt,
            refreshToken: 'rt-new',
            expiresIn: 900,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const authHeader = new Headers(init?.headers).get('Authorization');
      if (authHeader !== `Bearer ${freshJwt}`) {
        return new Response(JSON.stringify({ error: { code: 'expired', message: 'Expired' } }), {
          status: 401,
        });
      }

      return new Response(
        JSON.stringify({
          userId: 'u-1',
          avatarUrl: 'http://localhost:9000/nebron-media/a.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    configureApiClient({
      getAccessToken: () => accessToken,
      getRefreshToken: () => refreshToken,
      setTokens: (at, rt) => {
        accessToken = at;
        if (rt) refreshToken = rt;
      },
      onUnauthorized,
      getServerConfig: () => serverConfig,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const data = await apiRequest<{ userId: string; avatarUrl: string }>('core', '/me');
    expect(data.userId).toBe('u-1');
    expect(accessToken).toBe(freshJwt);
    expect(refreshToken).toBe('rt-new');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('throws PrivateAccountError on 403 private_account responses', async () => {
    const mockFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: { code: 'private_account', message: 'This account is private' } }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    });

    configureApiClient({
      getAccessToken: () => accessToken,
      getRefreshToken: () => refreshToken,
      setTokens: () => undefined,
      onUnauthorized,
      getServerConfig: () => serverConfig,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(apiRequest('core', '/users/u-2')).rejects.toBeInstanceOf(PrivateAccountError);
  });

  it('invokes onUnauthorized and throws ApiError when refresh fails', async () => {
    const mockFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { code: 'unauthorized', message: 'Denied' } }), {
        status: 401,
      });
    });

    configureApiClient({
      getAccessToken: () => accessToken,
      getRefreshToken: () => refreshToken,
      setTokens: () => undefined,
      onUnauthorized,
      getServerConfig: () => serverConfig,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await expect(apiRequest('core', '/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
