import AsyncStorage from '@react-native-async-storage/async-storage';

export type GlobalSearchTab =
  | 'all'
  | 'users'
  | 'posts'
  | 'reels'
  | 'live'
  | 'hashtags'
  | 'spaces';

export const GLOBAL_SEARCH_TABS: ReadonlyArray<{ id: GlobalSearchTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'users', label: 'Users' },
  { id: 'posts', label: 'Posts' },
  { id: 'reels', label: 'Reels' },
  { id: 'hashtags', label: 'Hashtags' },
  { id: 'spaces', label: 'Spaces' },
];

export const RECENT_SEARCHES_KEY = 'nebron:recent_searches';
export const MAX_RECENT_SEARCHES = 8;

export async function getRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

export async function addRecentSearch(query: string): Promise<string[]> {
  const clean = query.trim();
  const existing = await getRecentSearches();
  if (!clean) return existing;
  const next = [
    clean,
    ...existing.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export async function removeRecentSearch(query: string): Promise<string[]> {
  const existing = await getRecentSearches();
  const next = existing.filter((item) => item !== query);
  try {
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export async function clearRecentSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage error
  }
}
