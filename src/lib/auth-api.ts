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

export const authApi = {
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
