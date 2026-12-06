import { describe, it, expect, beforeEach, vi } from 'vitest';
import { isValidEmail, suggestEmailCorrection } from '../email-typo';
import { configureApiClient } from '../api-client';
import { authApi } from '../auth-api';
import { REFRESH_TOKEN_KEY, useAuthStore } from '@/stores/auth-store';
import { getSecureItem } from '../storage';

describe('email typo & validation helpers', () => {
  it('suggests fixes for common misspelled domains', () => {
    expect(suggestEmailCorrection('alice@gamil.com')).toBe('alice@gmail.com');
    expect(suggestEmailCorrection('bob@yaho.com')).toBe('bob@yahoo.com');
    expect(suggestEmailCorrection('carol@gmail.com')).toBeNull();
    expect(suggestEmailCorrection('invalid-email')).toBeNull();
  });

  it('validates standard emails accurately', () => {
    expect(isValidEmail('user@nebron.io')).toBe(true);
    expect(isValidEmail('bad-email')).toBe(false);
    expect(isValidEmail('no@domain')).toBe(false);
  });
});

describe('authApi & SecureStore session store', () => {
  beforeEach(async () => {
    await useAuthStore.getState().clearSession();
  });

  it('logs in, stores refreshToken, fetches /me, and clears on logout', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({
            accessToken: 'at-123',
            refreshToken: 'rt-123',
            expiresIn: 900,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/auth/me')) {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer at-123');
        return new Response(
          JSON.stringify({ userId: 'u-1', email: 'alice@nebron.io' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 404 });
    });

    configureApiClient({
      getAccessToken: () => useAuthStore.getState().accessToken,
      getRefreshToken: () => getSecureItem(REFRESH_TOKEN_KEY),
      setTokens: (at, rt) => useAuthStore.getState().setTokens(at, rt),
      onUnauthorized: () => useAuthStore.getState().clearSession(),
      getServerConfig: () => ({
        mode: 'direct',
        gatewayUrl: 'http://localhost:8088',
        directHost: 'localhost',
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await authApi.login('alice@nebron.io', 'Password123!');
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().accessToken).toBe('at-123');
    expect(useAuthStore.getState().user?.email).toBe('alice@nebron.io');
    expect(await getSecureItem(REFRESH_TOKEN_KEY)).toBe('rt-123');

    await authApi.logout();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(await getSecureItem(REFRESH_TOKEN_KEY)).toBeNull();
  });
});
