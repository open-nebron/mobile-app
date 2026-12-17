import type { ServerConfig } from './server-config';
import { trimTrailingSlash } from './server-config';

export type ShareTarget =
  | {
      kind: 'post';
      id: string;
      authorUsername?: string | null;
      authorName?: string | null;
      previewText?: string | null;
      thumbnailUrl?: string | null;
    }
  | {
      kind: 'reel';
      id: string;
      authorUsername?: string | null;
      authorName?: string | null;
      previewText?: string | null;
      thumbnailUrl?: string | null;
    }
  | {
      kind: 'space_invite';
      spaceId?: string | null;
      spaceName: string;
      code: string;
      url?: string | null;
    }
  | {
      kind: 'group_invite';
      conversationId?: string | null;
      groupName: string;
      code: string;
      url?: string | null;
    }
  | {
      kind: 'profile';
      userId: string;
      username: string;
      name?: string | null;
      avatarUrl?: string | null;
      isPrivate?: boolean;
    }
  | {
      kind: 'story';
      storyId: string;
      userId: string;
      username: string;
      caption?: string | null;
    }
  | {
      kind: 'comment';
      commentId: string;
      parentId: string;
      parentType: 'post' | 'reel';
      authorUsername?: string | null;
      body: string;
    }
  | {
      kind: 'live';
      streamId: string;
      title: string;
      hostUsername?: string | null;
    }
  | {
      kind: 'sticker_pack';
      packId: string;
      packName: string;
      shareCode: string;
      stickerCount?: number;
      coverUrl?: string | null;
    }
  | {
      kind: 'message';
      body: string;
      authorName?: string | null;
    };

export interface NebronLinkTarget {
  kind: 'reel' | 'post' | 'space_invite' | 'profile' | 'live' | 'sticker_pack';
  id: string;
  route: string;
  label: string;
  cta: string;
  url: string;
}

const LOCAL_HOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;

function isPublicGatewayUrl(raw?: string | null): boolean {
  const clean = (raw || '').trim();
  if (!clean) return false;
  if (!/^https?:\/\//i.test(clean)) return false;
  return !LOCAL_HOST_RE.test(clean);
}

/**
 * Returns the best externally reachable web base URL for shared Nebron links.
 */
export function resolvePublicWebBaseUrl(
  serverConfig?: Pick<ServerConfig, 'mode' | 'gatewayUrl' | 'directHost'>
): string {
  if (serverConfig?.mode === 'gateway' && isPublicGatewayUrl(serverConfig.gatewayUrl)) {
    return trimTrailingSlash(serverConfig.gatewayUrl);
  }
  return 'https://nebron.com';
}

/**
 * Normalizes a server-returned share URL, replacing local dev/Docker origins
 * (like http://localhost:3000) with the active public gateway or canonical Nebron domain.
 */
export function normalizeShareUrl(
  rawUrl: string | null | undefined,
  fallbackUrl: string,
  serverConfig?: Pick<ServerConfig, 'mode' | 'gatewayUrl' | 'directHost'>
): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return fallbackUrl;

  if (LOCAL_HOST_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const base = resolvePublicWebBaseUrl(serverConfig);
      return `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return fallbackUrl;
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${resolvePublicWebBaseUrl(serverConfig)}${trimmed}`;
  }

  return fallbackUrl;
}

/**
 * Builds the canonical share URL for a Nebron target.
 */
export function buildShareLink(
  target: ShareTarget,
  serverConfig?: Pick<ServerConfig, 'mode' | 'gatewayUrl' | 'directHost'>
): string {
  const base = resolvePublicWebBaseUrl(serverConfig);

  switch (target.kind) {
    case 'post':
      return `${base}/posts/${encodeURIComponent(target.id)}`;
    case 'reel':
      return `${base}/reels/${encodeURIComponent(target.id)}`;
    case 'space_invite':
      return normalizeShareUrl(
        target.url,
        `${base}/join/${encodeURIComponent(target.code)}`,
        serverConfig
      );
    case 'group_invite':
      return normalizeShareUrl(
        target.url,
        `${base}/chat?invite=${encodeURIComponent(target.code)}`,
        serverConfig
      );
    case 'profile':
      return target.isPrivate
        ? `${base}/u/${encodeURIComponent(target.userId)}`
        : `${base}/${encodeURIComponent(target.username)}`;
    case 'story':
      return `${base}/u/${encodeURIComponent(target.userId)}`;
    case 'comment': {
      const prefix = target.parentType === 'reel' ? 'reels' : 'posts';
      return `${base}/${prefix}/${encodeURIComponent(target.parentId)}#comment-${encodeURIComponent(target.commentId)}`;
    }
    case 'live':
      return `${base}/live/${encodeURIComponent(target.streamId)}`;
    case 'sticker_pack':
      return `${base}/stickers/pack/${encodeURIComponent(target.shareCode)}`;
    case 'message':
      return '';
  }
}

function cleanSnippet(text?: string | null, maxLen = 110): string {
  const single = (text || '').replace(/\s+/g, ' ').trim();
  if (!single) return '';
  return single.length > maxLen ? `${single.slice(0, maxLen - 1)}…` : single;
}

/**
 * Builds a clean, human-readable message for sharing into Nebron DMs, Groups, or Server channels.
 */
export function buildInAppChatMessage(
  target: ShareTarget,
  canonicalUrl: string,
  note?: string | null
): string {
  const prefixNote = (note || '').trim();
  let summary = '';

  switch (target.kind) {
    case 'post': {
      const handle = target.authorUsername ? `@${target.authorUsername}` : target.authorName || 'a creator';
      const snippet = cleanSnippet(target.previewText);
      summary = snippet
        ? `Shared post by ${handle}: "${snippet}"\n${canonicalUrl}`
        : `Shared post by ${handle}\n${canonicalUrl}`;
      break;
    }
    case 'reel': {
      const handle = target.authorUsername ? `@${target.authorUsername}` : target.authorName || 'a creator';
      const snippet = cleanSnippet(target.previewText);
      summary = snippet
        ? `Watch ${handle}'s Reel: "${snippet}"\n${canonicalUrl}`
        : `Watch ${handle}'s Reel on Nebron\n${canonicalUrl}`;
      break;
    }
    case 'space_invite':
      summary = `Join "${target.spaceName}" Server on Nebron\n${canonicalUrl}`;
      break;
    case 'group_invite':
      summary = `Join "${target.groupName}" Group on Nebron\n${canonicalUrl}`;
      break;
    case 'profile':
      summary = `Check out @${target.username} on Nebron\n${canonicalUrl}`;
      break;
    case 'story': {
      const snippet = cleanSnippet(target.caption);
      summary = snippet
        ? `Check out @${target.username}'s story: "${snippet}"\n${canonicalUrl}`
        : `Check out @${target.username}'s story on Nebron\n${canonicalUrl}`;
      break;
    }
    case 'comment': {
      const handle = target.authorUsername ? `@${target.authorUsername}` : 'someone';
      const snippet = cleanSnippet(target.body);
      summary = `Comment by ${handle}: "${snippet}"\n${canonicalUrl}`;
      break;
    }
    case 'live': {
      const handle = target.hostUsername ? `@${target.hostUsername}` : 'Creator';
      summary = `${handle} is live: "${cleanSnippet(target.title, 80) || 'Live Stream'}"\n${canonicalUrl}`;
      break;
    }
    case 'sticker_pack':
      summary = `Check out "${target.packName}" sticker pack on Nebron\n${canonicalUrl}`;
      break;
    case 'message':
      summary = target.authorName
        ? `${target.authorName}: ${target.body}`
        : target.body;
      break;
  }

  return prefixNote ? `${prefixNote}\n\n${summary}` : summary;
}

/**
 * Builds structured external OS share sheet content (`{ title, message, url }`)
 * always including a proper canonical URL rather than raw snippets or invite codes.
 */
export function buildExternalSharePayload(
  target: ShareTarget,
  canonicalUrl: string
): { title: string; message: string; url?: string } {
  switch (target.kind) {
    case 'post': {
      const who = target.authorUsername ? `@${target.authorUsername}` : target.authorName || 'Nebron';
      const snippet = cleanSnippet(target.previewText);
      return {
        title: `Post by ${who} on Nebron`,
        message: snippet ? `${who} on Nebron: "${snippet}"\n${canonicalUrl}` : `Check out this post by ${who} on Nebron\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    }
    case 'reel': {
      const who = target.authorUsername ? `@${target.authorUsername}` : target.authorName || 'Nebron';
      const snippet = cleanSnippet(target.previewText);
      return {
        title: `Reel by ${who} on Nebron`,
        message: snippet ? `Watch ${who}'s Reel: "${snippet}"\n${canonicalUrl}` : `Watch ${who}'s Reel on Nebron\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    }
    case 'space_invite':
      return {
        title: `Join ${target.spaceName} on Nebron`,
        message: `You're invited to join "${target.spaceName}" on Nebron.\nOpen link: ${canonicalUrl}`,
        url: canonicalUrl,
      };
    case 'group_invite':
      return {
        title: `Join ${target.groupName} on Nebron`,
        message: `Join our group "${target.groupName}" on Nebron:\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    case 'profile':
      return {
        title: `@${target.username} on Nebron`,
        message: `Connect with @${target.username} on Nebron\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    case 'story':
      return {
        title: `@${target.username}'s Story on Nebron`,
        message: `Check out @${target.username}'s story on Nebron\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    case 'comment': {
      const who = target.authorUsername ? `@${target.authorUsername}` : 'someone';
      return {
        title: `Comment by ${who} on Nebron`,
        message: `${who} commented on Nebron: "${cleanSnippet(target.body)}"\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    }
    case 'live': {
      const who = target.hostUsername ? `@${target.hostUsername}` : 'Creator';
      return {
        title: `${target.title} — Live on Nebron`,
        message: `${who} is live now on Nebron: "${cleanSnippet(target.title, 80)}"\nWatch live: ${canonicalUrl}`,
        url: canonicalUrl,
      };
    }
    case 'sticker_pack':
      return {
        title: `${target.packName} — Nebron Sticker Pack`,
        message: `Check out "${target.packName}" sticker pack on Nebron\n${canonicalUrl}`,
        url: canonicalUrl,
      };
    case 'message':
      return {
        title: target.authorName ? `Message from ${target.authorName}` : 'Shared message',
        message: target.body,
      };
  }
}

/**
 * Recognizes Nebron share URLs inside chat/channel messages so tapping them routes in-app
 * and messages can display rich preview cards.
 */
export function parseNebronLink(rawUrl: string): NebronLinkTarget | null {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname.replace(/\/+$/, '');

    const reelMatch = path.match(/^\/reels\/([^/]+)$/);
    if (reelMatch) {
      const id = decodeURIComponent(reelMatch[1]);
      return {
        kind: 'reel',
        id,
        route: `/reels/${encodeURIComponent(id)}`,
        label: 'Nebron Reel',
        cta: 'Watch Reel',
        url: rawUrl,
      };
    }

    const postMatch = path.match(/^\/posts\/([^/]+)$/);
    if (postMatch) {
      const id = decodeURIComponent(postMatch[1]);
      return {
        kind: 'post',
        id,
        route: `/posts/${encodeURIComponent(id)}`,
        label: 'Nebron Post',
        cta: 'View Post',
        url: rawUrl,
      };
    }

    const joinMatch = path.match(/^\/(?:spaces\/)?join\/([^/]+)$/);
    if (joinMatch) {
      const code = decodeURIComponent(joinMatch[1]);
      return {
        kind: 'space_invite',
        id: code,
        route: `/join/${encodeURIComponent(code)}`,
        label: 'Server Invite',
        cta: 'Join Server',
        url: rawUrl,
      };
    }

    const userMatch = path.match(/^\/u\/([^/]+)$/);
    if (userMatch) {
      const uid = decodeURIComponent(userMatch[1]);
      return {
        kind: 'profile',
        id: uid,
        route: `/users/${encodeURIComponent(uid)}`,
        label: 'Nebron Profile',
        cta: 'View Profile',
        url: rawUrl,
      };
    }

    const liveMatch = path.match(/^\/live(?:\/([^/]+))?$/);
    if (liveMatch) {
      const streamId = liveMatch[1] ? decodeURIComponent(liveMatch[1]) : '';
      return {
        kind: 'live',
        id: streamId,
        route: '/live',
        label: 'Live Stream',
        cta: 'Watch Live',
        url: rawUrl,
      };
    }

    const packMatch = path.match(/^\/stickers\/pack\/([^/]+)$/);
    if (packMatch) {
      const code = decodeURIComponent(packMatch[1]);
      return {
        kind: 'sticker_pack',
        id: code,
        route: `/stickers/pack/${encodeURIComponent(code)}`,
        label: 'Sticker Pack',
        cta: 'View & Save Pack',
        url: rawUrl,
      };
    }

    return null;
  } catch {
    return null;
  }
}
