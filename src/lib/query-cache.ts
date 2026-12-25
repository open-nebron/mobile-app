import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

export const QUERY_CACHE_KEY = 'nebron:rq-cache:v2';
const PERSIST_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_PERSISTED_QUERIES = 150;

interface PersistedEntry {
  queryKey: readonly unknown[];
  data: unknown;
  dataUpdatedAt: number;
}

const PERSISTABLE_ROOT_KEYS = new Set([
  'profile',
  'feed',
  'stories',
  'explore',
  'chat',
  'conversations',
  'messages',
  'chat-members',
  'chat-starred',
  'spaces',
  'space',
  'space-members',
  'space-unread',
  'space-mutes',
  'space-bots',
  'forum-threads',
  'channel-threads',
  'notifications',
  'incoming-follow-requests',
  'blocked-users',
  'saved',
  'call-history',
  'live-streams',
  'user-by-id',
  'relationship',
  'public-profile',
  'bot-profile',
]);

export function isPersistableQueryKey(queryKey: readonly unknown[]): boolean {
  const root = queryKey[0];
  return typeof root === 'string' && PERSISTABLE_ROOT_KEYS.has(root);
}

export function serializeQueryCache(entries: PersistedEntry[], now = Date.now()): string {
  const valid = entries
    .filter(
      (entry) =>
        isPersistableQueryKey(entry.queryKey) &&
        entry.data !== undefined &&
        now - entry.dataUpdatedAt < PERSIST_TTL_MS
    )
    .sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt)
    .slice(0, MAX_PERSISTED_QUERIES);

  return JSON.stringify(valid);
}

export function parseQueryCache(raw: string | null, now = Date.now()): PersistedEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is PersistedEntry =>
        Boolean(entry) &&
        Array.isArray(entry.queryKey) &&
        typeof entry.dataUpdatedAt === 'number' &&
        now - entry.dataUpdatedAt < PERSIST_TTL_MS
    );
  } catch {
    return [];
  }
}

export async function hydrateQueryClientFromStorage(queryClient: QueryClient): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(QUERY_CACHE_KEY);
    const entries = parseQueryCache(raw);
    for (const entry of entries) {
      if (queryClient.getQueryData(entry.queryKey) === undefined) {
        queryClient.setQueryData(entry.queryKey, entry.data, {
          updatedAt: entry.dataUpdatedAt,
        });
      }
    }
  } catch {
    // Ignore cache hydration failures
  }
}

export function subscribeQueryCachePersistence(queryClient: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    const queries = queryClient
      .getQueryCache()
      .getAll()
      .filter((q) => q.state.status === 'success' && q.state.data !== undefined)
      .map((q) => ({
        queryKey: q.queryKey,
        data: q.state.data,
        dataUpdatedAt: q.state.dataUpdatedAt,
      }));

    try {
      const payload = serializeQueryCache(queries);
      void AsyncStorage.setItem(QUERY_CACHE_KEY, payload).catch(() => undefined);
    } catch {
      // Ignore serialization issues
    }
  };

  const unsubscribe = queryClient.getQueryCache().subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 2500);
  });

  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}

export async function clearPersistedQueryCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(QUERY_CACHE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
