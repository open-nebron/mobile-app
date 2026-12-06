import { create } from 'zustand';
import type { AuthUser } from '@/types';
import {
  configureApiClient,
  refreshSessionSingleFlight,
} from '@/lib/api-client';
import { deleteSecureItem, getSecureItem, setSecureItem } from '@/lib/storage';
import { useServerStore } from './server-store';

export const REFRESH_TOKEN_KEY = 'nebron_mobile_refresh_token';

export type AuthStatus = 'idle' | 'hydrating' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  accessToken: string | null;
  user: AuthUser | null;
  hydrate: () => Promise<void>;
  setTokens: (accessToken: string, refreshToken?: string) => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  setStatus: (status: AuthStatus) => void;
  clearSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'idle',
  accessToken: null,
  user: null,

  setTokens: async (accessToken, refreshToken) => {
    set({ accessToken });
    if (refreshToken) {
      await setSecureItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  },

  setUser: (user) => set({ user }),
  setStatus: (status) => set({ status }),

  clearSession: async () => {
    await deleteSecureItem(REFRESH_TOKEN_KEY);
    set({
      accessToken: null,
      user: null,
      status: 'unauthenticated',
    });
  },

  hydrate: async () => {
    if (get().status === 'hydrating') return;
    set({ status: 'hydrating' });

    const storedRefresh = await getSecureItem(REFRESH_TOKEN_KEY);
    if (!storedRefresh) {
      set({ status: 'unauthenticated', accessToken: null, user: null });
      return;
    }

    const refreshed = await refreshSessionSingleFlight();
    if (!refreshed?.accessToken) {
      await deleteSecureItem(REFRESH_TOKEN_KEY);
      set({ status: 'unauthenticated', accessToken: null, user: null });
      return;
    }

    set({ accessToken: refreshed.accessToken, status: 'authenticated' });
  },
}));

export function bindMobileApiClient(): void {
  configureApiClient({
    getAccessToken: () => useAuthStore.getState().accessToken,
    getRefreshToken: () => getSecureItem(REFRESH_TOKEN_KEY),
    setTokens: (accessToken, refreshToken) =>
      useAuthStore.getState().setTokens(accessToken, refreshToken),
    onUnauthorized: () => useAuthStore.getState().clearSession(),
    getServerConfig: () => useServerStore.getState().config,
  });
}
