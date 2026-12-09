import type { Conversation } from '@/types';

export function computeTotalUnreadChats(
  conversations: Conversation[] | undefined,
  locallyUnreadConversationIds: string[] = []
): number {
  if (!conversations || conversations.length === 0) return 0;
  const localSet = new Set(locallyUnreadConversationIds);
  let total = 0;

  for (const conv of conversations) {
    if ((conv as Conversation & { archived?: boolean }).archived) continue;
    const serverUnread = typeof conv.unreadCount === 'number' && conv.unreadCount > 0 ? conv.unreadCount : 0;
    if (serverUnread > 0) {
      total += serverUnread;
    } else if (localSet.has(conv.id)) {
      total += 1;
    }
  }
  return total;
}

export function shouldShowInAppMessageToast(params: {
  pathname: string | null | undefined;
  currentUserId: string | null | undefined;
  senderId: string | null | undefined;
  conversationId: string | null | undefined;
  appState?: string | null;
}): boolean {
  const { pathname, currentUserId, senderId, conversationId, appState = 'active' } = params;
  if (appState !== 'active') return false;
  if (!conversationId || !senderId) return false;
  if (currentUserId && senderId === currentUserId) return false;

  const normalizedPath = (pathname || '').split('?')[0].replace(/\/+$/, '');
  const activeChatPath = `/chat/${conversationId}`;
  if (normalizedPath === activeChatPath || normalizedPath.startsWith(`${activeChatPath}/`)) {
    return false;
  }

  return true;
}

import { parseBotMessagePayload } from './bot-interactions-api';

export function formatInAppMessageSnippet(message: {
  encrypted?: boolean;
  body?: string | null;
  kind?: string;
}): string {
  if (message.encrypted) return 'Encrypted message';
  if (message.kind === 'sticker') return 'Sent a sticker';
  if (
    message.kind === 'bot' ||
    (typeof message.body === 'string' && message.body.trim().startsWith('{"type":"bot_message"'))
  ) {
    const parsed = parseBotMessagePayload(message);
    if (parsed.isBotPayload) {
      const botText = (parsed.text || parsed.embeds[0]?.title || parsed.embeds[0]?.description || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (botText) {
        return botText.length > 90 ? `${botText.slice(0, 87).trimEnd()}...` : botText;
      }
      return 'Sent an interactive message';
    }
  }
  const clean = typeof message.body === 'string' ? message.body.replace(/\s+/g, ' ').trim() : '';
  if (!clean) return 'Sent a message';
  return clean.length > 90 ? `${clean.slice(0, 87).trimEnd()}...` : clean;
}
