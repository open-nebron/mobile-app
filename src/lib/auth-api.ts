import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type {
  AuthUser,
  LoginResponse,
  RefreshResponse,
  RegisterResponse,
  SessionInfo,
} from '@/types';
import { apiRequest } from './api-client';
import { REFRESH_TOKEN_KEY, useAuthStore } from '@/stores/auth-store';
import { getSecureItem } from './storage';

WebBrowser.maybeCompleteAuthSession();

function base64UrlFromBytes(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    out += chars[b0 >> 2];
    out += chars[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += chars[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += chars[b2 & 63];
  }
  return out;
}

function randomBase64Url(byteLen = 32): string {
  const out = new Uint8Array(byteLen);
  const g = globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } };
  if (g.crypto?.getRandomValues) {
    g.crypto.getRandomValues(out);
  } else {
    for (let i = 0; i < byteLen; i++) {
      out[i] = Math.floor(Math.random() * 256);
    }
  }
  return base64UrlFromBytes(out);
}

// Pure-JS SHA-256 (FIPS 180-4) so S256 PKCE works reliably on Hermes with zero native deps
function sha256Bytes(ascii: string): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const bytes: number[] = [];
  for (let i = 0; i < ascii.length; i++) bytes.push(ascii.charCodeAt(i) & 0xff);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let i = 0; i < bytes.length; i += 64) {
    for (let j = 0; j < 16; j++) {
      w[j] =
        (bytes[i + j * 4]! << 24) |
        (bytes[i + j * 4 + 1]! << 16) |
        (bytes[i + j * 4 + 2]! << 8) |
        bytes[i + j * 4 + 3]!;
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]!) ^ rotr(18, w[j - 15]!) ^ (w[j - 15]! >>> 3);
      const s1 = rotr(17, w[j - 2]!) ^ rotr(19, w[j - 2]!) ^ (w[j - 2]! >>> 10);
      w[j] = (w[j - 16]! + s0 + w[j - 7]! + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j]! + w[j]!) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i]! >>> 24) & 0xff;
    out[i * 4 + 1] = (hs[i]! >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i]! >>> 8) & 0xff;
    out[i * 4 + 3] = hs[i]! & 0xff;
  }
  return out;
}

let pendingOAuthVerifier = '';
let pendingOAuthState = '';
let pendingOAuthRedirect = 'nebron://oauth/callback';

export const authApi = {
  async completeZenuxsOAuth(code: string, returnedState?: string): Promise<LoginResponse> {
    if (!code) {
      throw new Error('Missing authorization code from Zenuxs.');
    }
    if (pendingOAuthState && returnedState && returnedState !== pendingOAuthState) {
      throw new Error('Invalid OAuth state. Please try again.');
    }
    const codeVerifier = pendingOAuthVerifier;
    const redirectUri = pendingOAuthRedirect || 'nebron://oauth/callback';
    pendingOAuthVerifier = '';
    pendingOAuthState = '';

    const data = await apiRequest<LoginResponse>('auth', '/zenuxs/exchange', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ code, codeVerifier, redirectUri }),
    });

    if (!data?.accessToken) {
      throw new Error('Failed to complete Zenuxs sign-in.');
    }

    await useAuthStore.getState().setTokens(data.accessToken, data.refreshToken || '');
    try {
      const me = await authApi.me();
      useAuthStore.getState().setUser({ userId: me.userId, email: me.email, sessionId: me.sessionId });
    } catch {
      // Token is already stored
    }
    useAuthStore.getState().setStatus('authenticated');
    return data;
  },

  async loginWithZenuxs(): Promise<LoginResponse> {
    const cfg = await apiRequest<{
      enabled?: boolean;
      authServer?: string;
      clientId?: string;
      scope?: string;
    }>('auth', '/zenuxs/config', { method: 'GET', skipAuth: true });

    if (!cfg?.enabled || !cfg?.clientId || !cfg?.authServer) {
      throw new Error('Zenuxs OAuth is not configured on this server.');
    }

    const redirectUri = 'nebron://oauth/callback';
    const state = randomBase64Url(18);
    const codeVerifier = randomBase64Url(32);
    const codeChallenge = base64UrlFromBytes(sha256Bytes(codeVerifier));

    pendingOAuthState = state;
    pendingOAuthVerifier = codeVerifier;
    pendingOAuthRedirect = redirectUri;

    const qs = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      scope: cfg.scope || 'openid profile email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    const authUrl = `${cfg.authServer.replace(/\/+$/, '')}/oauth/authorize?${qs.toString()}`;
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

    if (result.type !== 'success' || !result.url) {
      throw new Error('Sign in was cancelled.');
    }

    const parsed = Linking.parse(result.url);
    const qp = parsed.queryParams || {};
    const oauthError = typeof qp.error_description === 'string'
      ? qp.error_description
      : typeof qp.error === 'string'
        ? qp.error
        : null;
    if (oauthError) {
      throw new Error(oauthError);
    }

    const code = typeof qp.code === 'string' ? qp.code : '';
    const returnedState = typeof qp.state === 'string' ? qp.state : '';
    return authApi.completeZenuxsOAuth(code, returnedState);
  },

  async login(email: string, password: string): Promise<LoginResponse> {
    const data = await apiRequest<LoginResponse>('auth', '/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email: email.trim(), password }),
    });

    await useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);

    try {
      const me = await authApi.me();
      useAuthStore.getState().setUser({ userId: me.userId, email: me.email, sessionId: me.sessionId });
    } catch {
      // Token is already stored; profile/me queries will still work
    }

    useAuthStore.getState().setStatus('authenticated');
    return data;
  },

  async register(email: string, password: string): Promise<RegisterResponse> {
    return apiRequest<RegisterResponse>('auth', '/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email: email.trim(), password }),
    });
  },

  async logout(): Promise<void> {
    const refreshToken = await getSecureItem(REFRESH_TOKEN_KEY);
    try {
      if (refreshToken) {
        await apiRequest<void>('auth', '/logout', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // Always clear local credentials even if network fails
    } finally {
      await useAuthStore.getState().clearSession();
    }
  },

  async refresh(refreshToken: string): Promise<RefreshResponse> {
    return apiRequest<RefreshResponse>('auth', '/refresh', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ refreshToken }),
    });
  },

  async me(): Promise<AuthUser> {
    return apiRequest<AuthUser>('auth', '/me', { method: 'GET' });
  },

  async getSessions(): Promise<{ sessions: SessionInfo[] }> {
    return apiRequest<{ sessions: SessionInfo[] }>('auth', '/sessions', { method: 'GET' });
  },

  async revokeSession(sessionId: string): Promise<void> {
    return apiRequest<void>('auth', `/sessions/${sessionId}`, { method: 'DELETE' });
  },

  async revokeOtherSessions(): Promise<void> {
    return apiRequest<void>('auth', '/sessions', { method: 'DELETE' });
  },
};
