export type NebronService =
  | 'auth'
  | 'core'
  | 'chat'
  | 'voice'
  | 'spaces'
  | 'recommendation'
  | 'notifications'
  | 'bots';

export type ServerConnectionMode = 'gateway' | 'direct';

export interface ServerConfig {
  mode: ServerConnectionMode;
  /**
   * Gateway base URL (e.g., Cloudflare tunnel `https://...trycloudflare.com`
   * or Nginx gateway `http://10.0.2.2:8088` / `http://localhost:3000`).
   * Used when mode === 'gateway'.
   */
  gatewayUrl: string;
  /**
   * Host used when mode === 'direct' to connect directly to microservice ports
   * (auth:4001, core:4002, chat:4003, voice:4004, spaces:4005, recommendation:4006, minio:9000).
   */
  directHost: string;
}

const DIRECT_SERVICE_PORTS: Record<NebronService, number> = {
  auth: 4001,
  core: 4002,
  chat: 4003,
  voice: 4004,
  spaces: 4005,
  recommendation: 4006,
  notifications: 4008,
  bots: 4009,
};

const GATEWAY_PREFIXES: Record<NebronService, string> = {
  auth: '/api/auth',
  core: '/api/core',
  chat: '/api/chat',
  voice: '/api/voice',
  spaces: '/api/spaces',
  recommendation: '/api/recommendation',
  notifications: '/api/notifications',
  bots: '/api/bots',
};

export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function getDefaultServerConfig(platformOs?: string): ServerConfig {
  const envGateway =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_API_URL : undefined;
  const envHost =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_DIRECT_HOST : undefined;

  if (envGateway && envGateway.trim()) {
    return {
      mode: 'gateway',
      gatewayUrl: trimTrailingSlash(envGateway.trim()),
      directHost: platformOs === 'android' ? '10.0.2.2' : 'localhost',
    };
  }

  return {
    mode: 'direct',
    gatewayUrl: platformOs === 'android' ? 'http://10.0.2.2:8088' : 'http://localhost:8088',
    directHost:
      envHost?.trim() || (platformOs === 'android' ? '10.0.2.2' : 'localhost'),
  };
}

/**
 * Resolves a microservice path into a full HTTP(S) request URL.
 * Note: For `auth`, pass paths starting with `/` (e.g., `/login`, `/refresh`, `/me`).
 * In `direct` mode, `auth-service` mounts routes under `/auth/*`; in `gateway` mode,
 * Nginx/Next proxies `/api/auth/*` directly to `auth-service/auth/*`.
 */
export function resolveServiceUrl(
  service: NebronService,
  path: string,
  config: ServerConfig
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  if (config.mode === 'gateway') {
    const base = trimTrailingSlash(config.gatewayUrl);
    return `${base}${GATEWAY_PREFIXES[service]}${cleanPath}`;
  }

  const host = config.directHost.trim() || 'localhost';
  const port = DIRECT_SERVICE_PORTS[service];
  if (service === 'auth') {
    const authPath = cleanPath.startsWith('/auth/') ? cleanPath : `/auth${cleanPath}`;
    return `http://${host}:${port}${authPath}`;
  }
  return `http://${host}:${port}${cleanPath}`;
}

/**
 * Resolves the Chat WebSocket endpoint (`ws://` or `wss://`).
 */
export function resolveChatWsUrl(config: ServerConfig): string {
  if (config.mode === 'gateway') {
    const base = trimTrailingSlash(config.gatewayUrl);
    if (base.startsWith('https://')) {
      return `${base.replace(/^https:\/\//, 'wss://')}/ws`;
    }
    if (base.startsWith('http://')) {
      return `${base.replace(/^http:\/\//, 'ws://')}/ws`;
    }
    return `ws://${base}/ws`;
  }
  const host = config.directHost.trim() || 'localhost';
  return `ws://${host}:4003/ws`;
}

/**
 * Resolves the LiveKit signaling URL (`ws://` or `wss://`) for calls and Space VCs.
 */
export function resolveLivekitWsUrl(
  config: ServerConfig,
  backendUrl?: string | null
): string {
  if (config.mode === 'gateway') {
    const base = trimTrailingSlash(config.gatewayUrl);
    if (base.startsWith('https://')) {
      return base.replace(/^https:\/\//, 'wss://');
    }
    if (base.startsWith('http://')) {
      return base.replace(/^http:\/\//, 'ws://');
    }
    return `wss://${base}`;
  }

  const host = config.directHost.trim() || 'localhost';
  if (backendUrl && !/localhost|127\.0\.0\.1/i.test(backendUrl)) {
    return trimTrailingSlash(backendUrl);
  }
  return `ws://${host}:7880`;
}

/**
 * Normalizes storage/media URLs (e.g., `http://localhost:9000/nebron-media/...` or
 * stale tunnel hosts) so avatars, post images, and reels load on mobile devices.
 */
export function normalizeMediaUrl(
  url: string | null | undefined,
  config: ServerConfig
): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('file://') || trimmed.startsWith('content://') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  const rewriteMediaOrigin = (mediaPath: string): string => {
    const cleanMediaPath = mediaPath.startsWith('/') ? mediaPath : `/${mediaPath}`;
    if (config.mode === 'gateway') {
      return `${trimTrailingSlash(config.gatewayUrl)}${cleanMediaPath}`;
    }
    const host = config.directHost.trim() || 'localhost';
    return `http://${host}:9000${cleanMediaPath}`;
  };

  if (trimmed === '/nebron-media' || trimmed.startsWith('/nebron-media/')) {
    return rewriteMediaOrigin(trimmed);
  }

  // Avoid global URL getters (.hostname/.port/.pathname) because React Native Hermes
  // throws "not implemented" on several URL properties.
  const match = /^https?:\/\/([^/?#:]+)(?::(\d+))?([^#]*)$/i.exec(trimmed);
  if (match) {
    const hostname = match[1].toLowerCase();
    const port = match[2] || '';
    const pathAndQuery = match[3] || '/';
    const pathname = pathAndQuery.split('?')[0] || '/';
    const isLocalOrigin =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === 'minio';
    const isStaleTunnel = hostname.endsWith('.trycloudflare.com');

    if (
      (isLocalOrigin && port === '9000') ||
      ((isLocalOrigin || isStaleTunnel) &&
        (pathname === '/nebron-media' || pathname.startsWith('/nebron-media/')))
    ) {
      return rewriteMediaOrigin(pathAndQuery);
    }
  }

  return trimmed;
}

export function normalizeMediaUrlsDeep<T>(input: T, config: ServerConfig): T {
  if (typeof input === 'string') {
    if (
      input.includes('/nebron-media/') ||
      input.startsWith('http://localhost:9000') ||
      input.startsWith('http://127.0.0.1:9000')
    ) {
      return normalizeMediaUrl(input, config) as unknown as T;
    }
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => normalizeMediaUrlsDeep(item, config)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      out[key] = normalizeMediaUrlsDeep(value, config);
    }
    return out as T;
  }
  return input;
}
