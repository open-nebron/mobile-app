import type { ReelItem } from '@/types';

/**
 * Builds an Expo Router route that opens the dedicated Reels viewer focused on a specific reel
 * (and optionally prioritized within an author's reels list), preserving the Back stack.
 */
export function buildReelRoute(reelId: string, userId?: string) {
  const encodedId = encodeURIComponent(reelId);
  return userId
    ? (`/reels/${encodedId}?userId=${encodeURIComponent(userId)}` as const)
    : (`/reels/${encodedId}` as const);
}

/**
 * Finds a reel by id across any number of cached reel arrays without throwing on undefined inputs.
 */
export function findReelInLists(
  reelId: string,
  ...lists: Array<readonly ReelItem[] | undefined>
): ReelItem | undefined {
  for (const list of lists) {
    if (!list) continue;
    const match = list.find((item) => item.id === reelId);
    if (match) return match;
  }
  return undefined;
}

/**
 * Orders the Reels swipe stack so a tapped reel plays first (index 0),
 * followed by remaining reels from the tapped profile (starting after the tapped reel),
 * then general feed reels, deduplicated by id and excluding hidden items.
 */
export function mergeReelsWithTarget(params: {
  targetReel?: ReelItem | null;
  userReels?: readonly ReelItem[];
  feedReels: readonly ReelItem[];
  hiddenIds?: ReadonlySet<string>;
}): ReelItem[] {
  const { targetReel, userReels, feedReels, hiddenIds } = params;
  const seen = new Set<string>();
  const out: ReelItem[] = [];

  const append = (item: ReelItem | null | undefined) => {
    if (!item || hiddenIds?.has(item.id) || seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };

  if (targetReel) {
    append(targetReel);
  }

  if (userReels && userReels.length > 0) {
    const startIdx = targetReel ? userReels.findIndex((r) => r.id === targetReel.id) : -1;
    if (startIdx >= 0) {
      for (const item of userReels.slice(startIdx + 1)) append(item);
      for (const item of userReels.slice(0, startIdx)) append(item);
    } else {
      for (const item of userReels) append(item);
    }
  }

  for (const item of feedReels) {
    append(item);
  }

  return out;
}
