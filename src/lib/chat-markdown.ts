import type {
  Conversation,
  LocationMessagePayload,
  StickerMessagePayload,
} from '@/types/chat';

export const CHAT_QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🙏', '🔥'] as const;

export const EMOJI_SHORTCODES: Record<string, string> = {
  heart: '\u2764\uFE0F',
  red_heart: '\u2764\uFE0F',
  fire: '\uD83D\uDD25',
  thumbsup: '\uD83D\uDC4D',
  '+1': '\uD83D\uDC4D',
  thumbsdown: '\uD83D\uDC4E',
  '-1': '\uD83D\uDC4E',
  smile: '\uD83D\uDE04',
  grin: '\uD83D\uDE01',
  joy: '\uD83D\uDE02',
  laughing: '\uD83D\uDE06',
  wink: '\uD83D\uDE09',
  blush: '\uD83D\uDE0A',
  heart_eyes: '\uD83D\uDE0D',
  thinking: '\uD83E\uDD14',
  sob: '\uD83D\uDE2D',
  cry: '\uD83D\uDE22',
  angry: '\uD83D\uDE20',
  clap: '\uD83D\uDC4F',
  '100': '\uD83D\uDCAF',
  sparkles: '\u2728',
  tada: '\uD83C\uDF89',
  rocket: '\uD83D\uDE80',
  star: '\u2B50',
  check: '\u2705',
  white_check_mark: '\u2705',
  x: '\u274C',
  warning: '\u26A0\uFE0F',
  wave: '\uD83D\uDC4B',
  pray: '\uD83D\uDE4F',
  eyes: '\uD83D\uDC40',
  skull: '\uD83D\uDC80',
  sunglasses: '\uD83D\uDE0E',
  party: '\uD83E\uDD73',
};

const SHORTCODE_REGEX = /:([a-z0-9_+-]{1,32}):/gi;
const URL_DETECT_REGEX = /https?:\/\/[^\s<>()]+/i;

export function replaceEmojiShortcodes(input: string): string {
  if (!input || !input.includes(':')) return input;
  return input.replace(SHORTCODE_REGEX, (full, name: string) => {
    return EMOJI_SHORTCODES[name.toLowerCase()] || full;
  });
}

export function extractFirstUrl(text: string): string | null {
  if (!text) return null;
  const m = text.match(URL_DETECT_REGEX);
  if (!m?.[0]) return null;
  return m[0].replace(/[.,!?;:'")\]}>]+$/, '');
}

export function stripChatMarkdown(input: string): string {
  if (!input) return '';
  let out = replaceEmojiShortcodes(input);
  out = out.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, '$1');
  out = out.replace(/`([^`\n]+)`/g, '$1');
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  out = out.replace(/~~([^~\n]+)~~/g, '$1');
  out = out.replace(/(^|[^\*])\*([^*\n]+)\*/g, '$1$2');
  out = out.replace(/^\s*>\s?/gm, '');
  return out.replace(/\s+/g, ' ').trim();
}

export function parseStickerMessageBody(body: string | null | undefined): StickerMessagePayload | null {
  if (!body || !body.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(body) as Partial<StickerMessagePayload>;
    if (!parsed || typeof parsed.stickerId !== 'string' || typeof parsed.fileUrl !== 'string') {
      return null;
    }
    return {
      stickerId: parsed.stickerId,
      packId: parsed.packId || '',
      fileUrl: parsed.fileUrl,
      name: parsed.name || 'sticker',
      format: parsed.format || 'webp',
      width: parsed.width,
      height: parsed.height,
    };
  } catch {
    return null;
  }
}

export function parseLocationMessageBody(body: string | null | undefined): LocationMessagePayload | null {
  if (!body || !body.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(body) as Partial<LocationMessagePayload>;
    if (
      !parsed ||
      typeof parsed.lat !== 'number' ||
      typeof parsed.lng !== 'number' ||
      (!parsed.shareId && !parsed.label && !parsed.address)
    ) {
      return null;
    }
    return {
      shareId: parsed.shareId || 'loc',
      lat: parsed.lat,
      lng: parsed.lng,
      label: parsed.label,
      address: parsed.address,
      mode: parsed.mode,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function formatMessagePreview(body: string | null | undefined): string {
  if (!body) return '';
  const sticker = parseStickerMessageBody(body);
  if (sticker) return `[Sticker] :${sticker.name}:`;
  const loc = parseLocationMessageBody(body);
  if (loc) return loc.label ? `[Location] ${loc.label}` : '[Location]';
  return stripChatMarkdown(body) || body;
}

export function formatConversationSnippet(conv: Conversation): string {
  const raw = conv.lastMessage;
  if (!raw) return 'No messages yet';
  if (raw.encrypted && !raw.body) return 'Encrypted message';
  const body = raw.body || '';
  if (!body) return 'No messages yet';
  if (parseStickerMessageBody(body)) return '[Sticker]';
  if (parseLocationMessageBody(body)) return '[Location]';
  return stripChatMarkdown(body) || body;
}

export function sortConversations(
  conversations: Conversation[],
  pinnedIds: string[],
  locallyUnreadIds: string[]
): Conversation[] {
  const pinnedSet = new Set(pinnedIds);
  const unreadSet = new Set(locallyUnreadIds);

  return [...conversations].sort((a, b) => {
    const aUnread = a.unreadCount > 0 || unreadSet.has(a.id) ? 1 : 0;
    const bUnread = b.unreadCount > 0 || unreadSet.has(b.id) ? 1 : 0;
    if (aUnread !== bUnread) return bUnread - aUnread;

    const aPinned = pinnedSet.has(a.id) ? 1 : 0;
    const bPinned = pinnedSet.has(b.id) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;

    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime;
  });
}

export function extractGroupInviteCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}
