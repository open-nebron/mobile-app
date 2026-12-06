import type { RefreshResponse } from '@/types';
import {
  getDefaultServerConfig,
  normalizeMediaUrlsDeep,
  resolveServiceUrl,
  type NebronService,
  type ServerConfig,
} from './server-config';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;
  retryAfterSeconds?: number;

  constructor(
    status: number,
    message: string,
    data?: unknown,
    retryAfterSeconds?: number,
    code?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.retryAfterSeconds = retryAfterSeconds;
    this.code = code;
  }
}

export class PrivateAccountError extends ApiError {
  constructor(message = 'This account is private', data?: unknown) {
    super(403, message, data, undefined, 'private_account');
    this.name = 'PrivateAccountError';
  }
}

export const DEFAULT_TIMEOUT_MS = 30_000;

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    if (typeof atob === 'function') {
      return atob(padded);
    }
    return null;
  } catch {
    return null;
  }
}

export function parseJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) return null;
  try {
    const parsed = JSON.parse(decoded) as { exp?: unknown };
    if (typeof parsed.exp === 'number' && Number.isFinite(parsed.exp)) {
      return parsed.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseRetryAfterSeconds(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs > 0 ? secs : 1;
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    const diff = Math.ceil((targetMs - Date.now()) / 1000);
    return diff > 0 ? diff : 1;
  }
  return null;
}

export interface ApiClientBindings {
  getAccessToken: () => string | null;
  getRefreshToken: () => Promise<string | null> | string | null;
  setTokens: (accessToken: string, refreshToken?: string) => Promise<void> | void;
  onUnauthorized: () => Promise<void> | void;
  getServerConfig: () => ServerConfig;
  fetchImpl?: typeof fetch;
}

let activeBindings: ApiClientBindings = {
  getAccessToken: () => null,
  getRefreshToken: () => null,
  setTokens: () => undefined,
  onUnauthorized: () => undefined,
  getServerConfig: () => getDefaultServerConfig(),
};

export function configureApiClient(bindings: ApiClientBindings): void {
  activeBindings = bindings;
}

let refreshInFlight: Promise<RefreshResponse | null> | null = null;

export async function refreshSessionSingleFlight(): Promise<RefreshResponse | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const refreshToken = await activeBindings.getRefreshToken();
      if (!refreshToken) return null;

      const fetchFn = activeBindings.fetchImpl ?? fetch;
      const url = resolveServiceUrl('auth', '/refresh', activeBindings.getServerConfig());
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) return null;
      const data = (await res.json()) as RefreshResponse;
      if (data?.accessToken) {
        await activeBindings.setTokens(data.accessToken, data.refreshToken);
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions extends RequestInit {
  _retry?: boolean;
  skipAuth?: boolean;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  service: NebronService,
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { _retry = false, skipAuth = false, timeoutMs = DEFAULT_TIMEOUT_MS, ...init } = options;
  const serverConfig = activeBindings.getServerConfig();
  const fetchFn = activeBindings.fetchImpl ?? fetch;
  const url = resolveServiceUrl(service, path, serverConfig);

  let token = !skipAuth ? activeBindings.getAccessToken() : null;
  if (!skipAuth && token) {
    const expMs = parseJwtExpiryMs(token);
    if (expMs !== null && expMs - Date.now() <= 30_000) {
      const refreshed = await refreshSessionSingleFlight();
      if (refreshed?.accessToken) {
        token = refreshed.accessToken;
      }
    }
  }

  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!skipAuth && token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchFn(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ApiError(
      0,
      isAbort ? 'Request timed out' : 'Network request failed. Check server connection.'
    );
  }
  clearTimeout(timeoutId);

  if (response.status === 401 && !_retry && !skipAuth && path !== '/refresh' && path !== '/login') {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed?.accessToken) {
      return apiRequest<T>(service, path, { ...options, _retry: true });
    }
    await activeBindings.onUnauthorized();
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  let data: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const errObj =
      data && typeof data === 'object' ? (data as Record<string, any>) : null;
    const nestedErr =
      errObj?.error && typeof errObj.error === 'object' ? errObj.error : null;
    const message =
      nestedErr?.message ||
      errObj?.message ||
      `Request failed (${response.status})`;
    const code = nestedErr?.code || errObj?.code;
    const retryAfter = parseRetryAfterSeconds(response.headers.get('Retry-After'));

    if (response.status === 403 && (code === 'private_account' || response.headers.get('X-Private-Account') === '1')) {
      throw new PrivateAccountError(message, data);
    }
    throw new ApiError(response.status, message, data, retryAfter ?? undefined, code);
  }

  return normalizeMediaUrlsDeep(data as T, serverConfig);
}
