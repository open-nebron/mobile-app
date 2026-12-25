import { Platform } from 'react-native';
import { create } from 'zustand';
import {
  getDefaultServerConfig,
  trimTrailingSlash,
  type ServerConfig,
  type ServerConnectionMode,
} from '@/lib/server-config';
import { getSecureItem, setSecureItem } from '@/lib/storage';

const SERVER_CONFIG_STORAGE_KEY = 'nebron_mobile_server_config';

interface ServerState {
  config: ServerConfig;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  updateConfig: (patch: Partial<ServerConfig>) => Promise<void>;
  setMode: (mode: ServerConnectionMode) => Promise<void>;
}

export const useServerStore = create<ServerState>((set, get) => ({
  config: getDefaultServerConfig(Platform.OS),
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await getSecureItem(SERVER_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ServerConfig>;
        const defaults = getDefaultServerConfig(Platform.OS);
        const rawGw = parsed.gatewayUrl ? trimTrailingSlash(parsed.gatewayUrl) : '';
        const isStaleLocal =
          /^https?:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2)(:\d+)?$/i.test(rawGw) ||
          /trycloudflare\.com/i.test(rawGw);
        const nextGatewayUrl = !rawGw || (isStaleLocal && !/^(127\.0\.0\.1|localhost|10\.0\.2\.2)/i.test(defaults.gatewayUrl.replace(/^https?:\/\//i, '')))
          ? defaults.gatewayUrl
          : rawGw;
        set({
          config: {
            mode: parsed.mode === 'gateway' || parsed.mode === 'direct' ? (isStaleLocal ? defaults.mode : parsed.mode) : defaults.mode,
            gatewayUrl: nextGatewayUrl,
            directHost: parsed.directHost?.trim() || defaults.directHost,
          },
          hydrated: true,
        });
        return;
      }
    } catch {
      // Fall back to defaults
    }
    set({ hydrated: true });
  },

  updateConfig: async (patch) => {
    const current = get().config;
    const next: ServerConfig = {
      mode: patch.mode ?? current.mode,
      gatewayUrl:
        patch.gatewayUrl !== undefined
          ? trimTrailingSlash(patch.gatewayUrl.trim()) || current.gatewayUrl
          : current.gatewayUrl,
      directHost:
        patch.directHost !== undefined
          ? patch.directHost.trim() || current.directHost
          : current.directHost,
    };
    set({ config: next });
    await setSecureItem(SERVER_CONFIG_STORAGE_KEY, JSON.stringify(next));
  },

  setMode: async (mode) => {
    await get().updateConfig({ mode });
  },
}));
