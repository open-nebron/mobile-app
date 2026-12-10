import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { ChatMessage } from '@/types/chat';

const PINNED_KEY = 'nebron.chat.pinned.v1';
const UNREAD_KEY = 'nebron.chat.unread.v1';
const DRAFTS_KEY = 'nebron.chat.drafts.v1';

export type PresenceStateValue = 'active' | 'away' | 'focus' | 'hidden' | 'offline';
export type SelfPresenceState = 'active' | 'away' | 'focus' | 'hidden';

interface ChatPrefsState {
  hydrated: boolean;
  pinnedConversationIds: string[];
  locallyUnreadConversationIds: string[];
  drafts: Record<string, string>;
  onlineUserIds: Record<string, boolean>;
  presenceStatesByUser: Record<string, PresenceStateValue>;
  myPresenceState: SelfPresenceState;
  myPresenceOverride: SelfPresenceState | null;
  typingByConversation: Record<string, Record<string, boolean>>;
  peerReadMessageIds: Record<string, string>;
  ephemeralMessagesByConversation: Record<string, ChatMessage[]>;
  hydrate: () => Promise<void>;
  togglePinConversation: (conversationId: string) => boolean;
  toggleLocallyUnreadConversation: (conversationId: string) => boolean;
  clearLocallyUnreadConversation: (conversationId: string) => void;
  setDraft: (conversationId: string, text: string) => void;
  clearDraft: (conversationId: string) => void;
  setMyPresenceState: (state: SelfPresenceState) => void;
  setMyPresenceOverride: (override: SelfPresenceState | null) => void;
  setPresence: (userId: string, online: boolean, state?: PresenceStateValue) => void;
  setTyping: (conversationId: string, userId: string, typing: boolean) => void;
  setPeerReadMessage: (conversationId: string, messageId: string) => void;
  addEphemeralMessage: (conversationId: string, message: ChatMessage) => void;
  dismissEphemeralMessage: (conversationId: string, messageId: string) => void;
}

function persistJson(key: string, value: unknown): void {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
}

export const useChatPrefsStore = create<ChatPrefsState>((set, get) => ({
  hydrated: false,
  pinnedConversationIds: [],
  locallyUnreadConversationIds: [],
  drafts: {},
  onlineUserIds: {},
  presenceStatesByUser: {},
  myPresenceState: 'active',
  myPresenceOverride: null,
  typingByConversation: {},
  peerReadMessageIds: {},
  ephemeralMessagesByConversation: {},

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const [pinnedRaw, unreadRaw, draftsRaw] = await Promise.all([
        AsyncStorage.getItem(PINNED_KEY),
        AsyncStorage.getItem(UNREAD_KEY),
        AsyncStorage.getItem(DRAFTS_KEY),
      ]);
      set({
        hydrated: true,
        pinnedConversationIds: pinnedRaw ? JSON.parse(pinnedRaw) : [],
        locallyUnreadConversationIds: unreadRaw ? JSON.parse(unreadRaw) : [],
        drafts: draftsRaw ? JSON.parse(draftsRaw) : {},
      });
    } catch {
      set({ hydrated: true });
    }
  },

  togglePinConversation: (conversationId) => {
    const prev = get().pinnedConversationIds;
    const isPinned = prev.includes(conversationId);
    const next = isPinned
      ? prev.filter((id) => id !== conversationId)
      : [conversationId, ...prev];
    set({ pinnedConversationIds: next });
    persistJson(PINNED_KEY, next);
    return !isPinned;
  },

  toggleLocallyUnreadConversation: (conversationId) => {
    const prev = get().locallyUnreadConversationIds;
    const isUnread = prev.includes(conversationId);
    const next = isUnread
      ? prev.filter((id) => id !== conversationId)
      : [...prev, conversationId];
    set({ locallyUnreadConversationIds: next });
    persistJson(UNREAD_KEY, next);
    return !isUnread;
  },

  clearLocallyUnreadConversation: (conversationId) => {
    const prev = get().locallyUnreadConversationIds;
    if (!prev.includes(conversationId)) return;
    const next = prev.filter((id) => id !== conversationId);
    set({ locallyUnreadConversationIds: next });
    persistJson(UNREAD_KEY, next);
  },

  setDraft: (conversationId, text) => {
    const prev = get().drafts;
    const next = { ...prev };
    if (text) {
      next[conversationId] = text;
    } else {
      delete next[conversationId];
    }
    set({ drafts: next });
    persistJson(DRAFTS_KEY, next);
  },

  clearDraft: (conversationId) => {
    const prev = get().drafts;
    if (!(conversationId in prev)) return;
    const next = { ...prev };
    delete next[conversationId];
    set({ drafts: next });
    persistJson(DRAFTS_KEY, next);
  },

  setMyPresenceState: (myPresenceState) => set({ myPresenceState }),

  setMyPresenceOverride: (myPresenceOverride) => set({ myPresenceOverride }),

  setPresence: (userId, online, presenceState) => {
    if (!userId) return;
    const resolvedState: PresenceStateValue =
      presenceState ?? (online ? 'active' : 'offline');
    set((state) => ({
      onlineUserIds: { ...state.onlineUserIds, [userId]: online },
      presenceStatesByUser: {
        ...state.presenceStatesByUser,
        [userId]: resolvedState,
      },
    }));
  },

  setTyping: (conversationId, userId, typing) => {
    if (!conversationId || !userId) return;
    set((state) => {
      const current = { ...(state.typingByConversation[conversationId] || {}) };
      if (typing) current[userId] = true;
      else delete current[userId];
      return {
        typingByConversation: {
          ...state.typingByConversation,
          [conversationId]: current,
        },
      };
    });
  },

  setPeerReadMessage: (conversationId, messageId) => {
    if (!conversationId || !messageId) return;
    set((state) => ({
      peerReadMessageIds: {
        ...state.peerReadMessageIds,
        [conversationId]: messageId,
      },
    }));
  },

  addEphemeralMessage: (conversationId, message) => {
    if (!conversationId || !message?.id) return;
    set((state) => {
      const prev = state.ephemeralMessagesByConversation[conversationId] || [];
      if (prev.some((m) => m.id === message.id)) return state;
      return {
        ephemeralMessagesByConversation: {
          ...state.ephemeralMessagesByConversation,
          [conversationId]: [...prev, { ...message, ephemeral: true }],
        },
      };
    });
  },

  dismissEphemeralMessage: (conversationId, messageId) => {
    if (!conversationId || !messageId) return;
    set((state) => {
      const prev = state.ephemeralMessagesByConversation[conversationId] || [];
      const next = prev.filter((m) => m.id !== messageId);
      return {
        ephemeralMessagesByConversation: {
          ...state.ephemeralMessagesByConversation,
          [conversationId]: next,
        },
      };
    });
  },
}));
