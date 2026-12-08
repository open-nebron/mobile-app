export interface NotificationTapData {
  url?: unknown;
  type?: unknown;
  conversationId?: unknown;
  callId?: unknown;
  postId?: unknown;
  reelId?: unknown;
  streamId?: unknown;
  followerId?: unknown;
  userId?: unknown;
  actorId?: unknown;
  [key: string]: unknown;
}

function asNonEmptyString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

/**
 * Translates notification payload metadata into an internal Expo Router path:
 * - Chat -> /chat/[id]
 * - Call -> /incoming-call/[id]
 * - Post -> /posts/[id]
 * - Reel -> /reels/[id]
 */
export function resolveNotificationDeepLink(
  rawData: Record<string, unknown> | null | undefined
): string | null {
  if (!rawData || typeof rawData !== 'object') return null;
  const data = rawData as NotificationTapData;

  const rawUrl = asNonEmptyString(data.url);
  if (rawUrl) {
    const clean = rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
      ? rawUrl.replace(/^https?:\/\/[^/]+/, '') || '/'
      : rawUrl;

    const liveMatch = /^\/live\/([^/?#]+)/.exec(clean);
    if (liveMatch?.[1]) {
      return `/live?streamId=${encodeURIComponent(liveMatch[1])}`;
    }

    if (
      clean.startsWith('/chat/') ||
      clean.startsWith('/incoming-call/') ||
      clean.startsWith('/posts/') ||
      clean.startsWith('/reels/') ||
      clean.startsWith('/users/') ||
      clean.startsWith('/notifications') ||
      clean.startsWith('/live')
    ) {
      return clean;
    }
  }

  const callId = asNonEmptyString(data.callId);
  if (callId || data.type === 'voice.call.ringing') {
    if (callId) return `/incoming-call/${encodeURIComponent(callId)}`;
  }

  const conversationId = asNonEmptyString(data.conversationId);
  if (conversationId || data.type === 'chat.message.created') {
    if (conversationId) return `/chat/${encodeURIComponent(conversationId)}`;
  }

  const reelId = asNonEmptyString(data.reelId);
  if (reelId) {
    return `/reels/${encodeURIComponent(reelId)}`;
  }

  const postId = asNonEmptyString(data.postId);
  if (postId) {
    return `/posts/${encodeURIComponent(postId)}`;
  }

  const streamId = asNonEmptyString(data.streamId);
  if (streamId) {
    return `/live?streamId=${encodeURIComponent(streamId)}`;
  }

  const followerId = asNonEmptyString(data.followerId) ?? asNonEmptyString(data.actorId);
  if (data.type === 'core.user.followed' && followerId) {
    return `/users/${encodeURIComponent(followerId)}`;
  }

  return '/notifications';
}
