import { describe, expect, it } from 'vitest';
import {
  isPersistableQueryKey,
  parseQueryCache,
  serializeQueryCache,
} from '../query-cache';

describe('query-cache persistence helpers', () => {
  it('filters persistable root keys cleanly', () => {
    expect(isPersistableQueryKey(['feed', 'for-you'])).toBe(true);
    expect(isPersistableQueryKey(['profile', 'me'])).toBe(true);
    expect(isPersistableQueryKey(['ephemeral-draft'])).toBe(false);
    expect(isPersistableQueryKey([123])).toBe(false);
  });

  it('serializes and parses fresh persistable cache entries while dropping expired entries', () => {
    const now = 1_700_000_000_000;
    const expiredAt = now - 1000 * 60 * 60 * 24;
    const raw = serializeQueryCache(
      [
        { queryKey: ['profile', 'me'], data: { username: 'rishabh' }, dataUpdatedAt: now - 1000 },
        { queryKey: ['feed', 'for-you'], data: { pages: [] }, dataUpdatedAt: now - 2000 },
        { queryKey: ['temp'], data: 'skip', dataUpdatedAt: now },
        { queryKey: ['feed', 'old'], data: [], dataUpdatedAt: expiredAt },
      ],
      now
    );
    const parsed = parseQueryCache(raw, now);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].queryKey).toEqual(['profile', 'me']);
    expect(parsed[1].queryKey).toEqual(['feed', 'for-you']);
  });
});
