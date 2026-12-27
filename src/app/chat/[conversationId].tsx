import * as React from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { uploadMobileChatMedia } from '@/lib/chat-media';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Forward,
  Languages,
  Link2,
  Lock,
  MapPin,
  MoreVertical,
  Navigation,
  Paperclip,
  Pencil,
  Phone,
  Image as ImageIcon,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SmilePlus,
  Star,
  Sticker,
  Trash2,
  User as UserIcon,
  Users,
  Video,
  VolumeX,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import {
  ActionSheetModal,
  ConfirmModal,
  type CustomSheetAction,
} from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { MessageRichBody } from '@/components/chat/MessageRichBody';
import { SlashCommandBar } from '@/components/chat/SlashCommandBar';
import { MentionSuggestionsBar } from '@/components/chat/MentionSuggestionsBar';
import { VoiceNoteRecorder } from '@/components/chat/VoiceNoteRecorder';
import {
  StickerHoldModal,
  type ShareStickerPackPayload,
} from '@/components/chat/StickerHoldModal';
import { StickerPickerModal } from '@/components/chat/StickerPickerModal';
import { EmojiPickerModal } from '@/components/chat/EmojiPickerModal';
import { LocationShareModal } from '@/components/chat/LocationShareModal';
import { ForwardMessageModal } from '@/components/chat/ForwardMessageModal';
import { GroupSettingsModal } from '@/components/chat/GroupSettingsModal';
import { ReportPostModal } from '@/components/feed/ReportPostModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { chatApi } from '@/lib/chat-api';
import type { ShareTarget } from '@/lib/share-utils';
import { socialApi } from '@/lib/social-api';
import { ApiError } from '@/lib/api-client';
import {
  CHAT_QUICK_REACTIONS,
  extractFirstUrl,
  formatMessagePreview,
  parseStickerMessageBody,
} from '@/lib/chat-markdown';
import { normalizeMediaUrl } from '@/lib/server-config';
import { useProfile } from '@/hooks/useProfile';
import { useConversationDisplay } from '@/hooks/useUser';
import { getWsClient } from '@/hooks/useWs';
import { useAppTheme } from '@/lib/theme';
import { useChatPrefsStore } from '@/stores/chat-store';
import { useCallStore } from '@/stores/call-store';
import { voiceApi } from '@/lib/voice-api';
import { useServerStore } from '@/stores/server-store';
import type { ChatMessage, StickerItem, StickerMessagePayload } from '@/types/chat';

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMMM d, yyyy');
}

export default function ChatRoomScreen() {
  const { conversationId, messageId: targetMessageIdParam } = useLocalSearchParams<{
    conversationId: string;
    messageId?: string;
  }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const { palette, shared } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);

  const {
    pinnedConversationIds,
    onlineUserIds,
    peerReadMessageIds,
    drafts,
    ephemeralMessagesByConversation,
    setDraft,
    clearDraft,
    clearLocallyUnreadConversation,
    togglePinConversation,
  } = useChatPrefsStore();

  const listRef = React.useRef<FlatList<ChatMessage>>(null);
  const initialScrolledRef = React.useRef<string | null>(null);
  const pinToBottomRef = React.useRef<boolean>(true);
  const unreadBoundaryIdRef = React.useRef<string | null>(null);
  const [body, setBody] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessage | null>(null);
  const [typingUser, setTypingUser] = React.useState<string | null>(null);
  const handleSwipeReply = React.useCallback((msg: ChatMessage) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setReplyTo(msg);
  }, []);

  const handleSwipeForward = React.useCallback((msg: ChatMessage) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setForwardMsg(msg);
  }, []);

  const [actionMsg, setActionMsg] = React.useState<ChatMessage | null>(null);
  const [stickerHold, setStickerHold] = React.useState<{
    sticker: StickerMessagePayload;
    message: ChatMessage;
  } | null>(null);
  const [forwardMsg, setForwardMsg] = React.useState<ChatMessage | null>(null);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [reportTarget, setReportTarget] = React.useState<{
    type: 'message' | 'user';
    id: string;
  } | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = React.useState(false);
  const [muteSheetOpen, setMuteSheetOpen] = React.useState(false);
  const [pinnedModalOpen, setPinnedModalOpen] = React.useState(false);
  const [groupSettingsOpen, setGroupSettingsOpen] = React.useState(false);
  const [stickerOpen, setStickerOpen] = React.useState(false);
  const [pendingSticker, setPendingSticker] = React.useState<StickerItem | null>(null);
  const [sendingSticker, setSendingSticker] = React.useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = React.useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = React.useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<{
    label: string;
    sent: number;
    total: number;
    percent: number;
  } | null>(null);
  const [locationModalOpen, setLocationModalOpen] = React.useState(false);
  const [locationMode, setLocationMode] = React.useState<'static' | 'live'>('static');
  const [encryptionOpen, setEncryptionOpen] = React.useState(false);
  const [warnDismissed, setWarnDismissed] = React.useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = React.useState(false);
  const [encryptFallbackBody, setEncryptFallbackBody] = React.useState<string | null>(null);
  const [dismissedUrl, setDismissedUrl] = React.useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = React.useState(false);

  // Older pagination messages
  const [olderMessages, setOlderMessages] = React.useState<ChatMessage[]>([]);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [noMoreOlder, setNoMoreOlder] = React.useState(false);

  // In-thread search
  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const [threadQuery, setThreadQuery] = React.useState('');
  const [searchMatchIdx, setSearchMatchIdx] = React.useState(0);
  const [flashMessageId, setFlashMessageId] = React.useState<string | null>(null);

  // Translations cache
  const [translations, setTranslations] = React.useState<
    Record<string, { text: string; hidden?: boolean; loading?: boolean }>
  >({});

  React.useEffect(() => {
    if (!conversationId) return;
    clearLocallyUnreadConversation(conversationId);
    initialScrolledRef.current = null;
    pinToBottomRef.current = !targetMessageIdParam;
    unreadBoundaryIdRef.current = null;
    setOlderMessages([]);
    setNoMoreOlder(false);
    setPendingSticker(null);
    setWarnDismissed(false);
    const saved = drafts[conversationId];
    if (saved && !editingMsg) {
      setBody(saved);
    } else if (!editingMsg) {
      setBody('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
  });

  const requestsQuery = useQuery({
    queryKey: ['conversations', 'requests'],
    queryFn: () => chatApi.listRequests(),
  });

  const conversation = React.useMemo(() => {
    return (
      (conversationsQuery.data || []).find((c) => c.id === conversationId) ||
      (requestsQuery.data || []).find((c) => c.id === conversationId)
    );
  }, [conversationsQuery.data, requestsQuery.data, conversationId]);

  const isDirect = conversation?.kind === 'direct';
  const isGroup = conversation?.kind === 'group';
  const {
    peerId: resolvedPeerId,
    title: displayTitle,
    avatarUrl: peerAvatarUrl,
    verified: peerVerified,
  } = useConversationDisplay(conversation);
  const peerUserId = resolvedPeerId || undefined;

  const groupMembersQuery = useQuery({
    queryKey: ['chat-members', conversationId],
    queryFn: () => chatApi.listMembers(conversationId!, { limit: 100 }),
    enabled: Boolean(conversationId && isGroup),
    staleTime: 30_000,
  });

  const recipientIds = React.useMemo(() => {
    if (isGroup) {
      return (groupMembersQuery.data?.data || [])
        .map((m) => m.userId)
        .filter((uid) => Boolean(uid && uid !== profile?.userId));
    }
    if (isDirect && peerUserId) return [peerUserId];
    return [] as string[];
  }, [groupMembersQuery.data?.data, isDirect, isGroup, peerUserId, profile?.userId]);

  const keyStatusQuery = useQuery({
    queryKey: ['peer-key-status', conversationId, recipientIds.join(',')],
    queryFn: () => chatApi.getUsersKeyStatus(recipientIds),
    enabled: recipientIds.length > 0,
    staleTime: 60_000,
  });

  const keySummary = React.useMemo(() => {
    const map = keyStatusQuery.data?.status;
    if (!map || recipientIds.length === 0) return null;
    const withKeys = recipientIds.filter((id) => Boolean(map[id]));
    const withoutKeys = recipientIds.filter((id) => !map[id]);
    const mode: 'encrypted' | 'partial' | 'plaintext' =
      withKeys.length === recipientIds.length
        ? 'encrypted'
        : withKeys.length > 0
          ? 'partial'
          : 'plaintext';
    return { total: recipientIds.length, withKeys, withoutKeys, mode };
  }, [keyStatusQuery.data?.status, recipientIds]);

  const relationshipQuery = useQuery({
    queryKey: ['relationship', peerUserId],
    queryFn: () => chatApi.getRelationship(peerUserId!),
    enabled: Boolean(isDirect && peerUserId),
  });

  const activeCallQuery = useQuery({
    queryKey: ['active-call'],
    queryFn: () => voiceApi.getActiveCall(),
    enabled: Boolean(conversationId),
    refetchInterval: 8_000,
    staleTime: 4_000,
  });

  const chatActiveCall = React.useMemo(() => {
    const c = activeCallQuery.data?.call;
    if (!c) return null;
    if (isGroup && c.conversationId === conversationId) return c;
    if (isDirect && peerUserId && (c.callerId === peerUserId || c.calleeId === peerUserId)) {
      return c;
    }
    return null;
  }, [activeCallQuery.data?.call, isGroup, isDirect, conversationId, peerUserId]);

  const handleJoinChatActiveCall = React.useCallback(async () => {
    if (!chatActiveCall) return;
    const myId = profile?.userId || '';
    const store = useCallStore.getState();
    const isOutgoing = chatActiveCall.callerId === myId;
    try {
      if (chatActiveCall.state === 'ringing') {
        if (chatActiveCall.calleeId === myId) {
          store.setCallState({
            kind: 'incoming',
            callId: chatActiveCall.id,
            callerId: chatActiveCall.callerId,
            roomName: chatActiveCall.roomName,
            mode: chatActiveCall.mode || 'audio',
            isGroup: Boolean(chatActiveCall.conversationId),
            conversationId: chatActiveCall.conversationId || undefined,
            startedAt: chatActiveCall.startedAt,
          });
        } else {
          store.setCallState({
            kind: 'outgoing',
            callId: chatActiveCall.id,
            calleeId: chatActiveCall.calleeId,
            roomName: chatActiveCall.roomName,
            mode: chatActiveCall.mode || 'audio',
            isGroup: Boolean(chatActiveCall.conversationId),
            conversationId: chatActiveCall.conversationId || undefined,
            startedAt: chatActiveCall.startedAt,
          });
        }
        return;
      }
      const tokens = await voiceApi.refreshTokens(chatActiveCall.id);
      store.setCallState({
        kind: 'active',
        callId: chatActiveCall.id,
        roomName: chatActiveCall.roomName,
        livekitUrl: tokens.livekitUrl,
        token: tokens.token,
        peerId: peerUserId,
        mode: chatActiveCall.mode || 'audio',
        isGroup: Boolean(chatActiveCall.conversationId),
        isCaller: isOutgoing,
        conversationId: chatActiveCall.conversationId || undefined,
        startedAt: chatActiveCall.startedAt,
      });
    } catch {
      void activeCallQuery.refetch();
    }
  }, [chatActiveCall, profile?.userId, peerUserId, activeCallQuery]);

  const messagesQuery = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId!, { limit: 50 }),
    enabled: Boolean(conversationId),
    staleTime: 30_000,
    gcTime: 1000 * 60 * 60 * 24,
  });

  const starredQuery = useQuery({
    queryKey: ['chat-starred'],
    queryFn: () => chatApi.listStarred({ limit: 50 }),
  });

  const pinnedQuery = useQuery({
    queryKey: ['chat-pinned', conversationId],
    queryFn: () => chatApi.listPinnedMessages(conversationId!),
    enabled: Boolean(conversationId && pinnedModalOpen),
  });

  const starredIds = React.useMemo(
    () => new Set((starredQuery.data?.data || []).map((s) => s.messageId)),
    [starredQuery.data]
  );

  const ephemeralList = conversationId
    ? ephemeralMessagesByConversation[conversationId]
    : undefined;

  const messages = React.useMemo(() => {
    const latest = messagesQuery.data?.data || [];
    const byId = new Map<string, ChatMessage>();
    for (const m of olderMessages) {
      if (m.id) byId.set(m.id, m);
    }
    for (const m of latest) {
      if (m.id) byId.set(m.id, m);
    }
    for (const em of ephemeralList || []) {
      if (em.id) byId.set(em.id, em);
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [messagesQuery.data, olderMessages, ephemeralList]);

  // Capture initial unread boundary once when entering
  if (
    !unreadBoundaryIdRef.current &&
    (conversation?.unreadCount ?? 0) > 0 &&
    messages.length > 0
  ) {
    const startIdx = Math.max(0, messages.length - (conversation?.unreadCount ?? 0));
    const candidate = messages[startIdx];
    if (candidate?.id && candidate.senderId !== profile?.userId) {
      unreadBoundaryIdRef.current = candidate.id;
    }
  }

  const reversedMessages = React.useMemo(() => [...messages].reverse(), [messages]);

  // Track which own messages are read by peer (index in inverted list: higher index = older/read)
  const peerReadMsgId = conversationId ? peerReadMessageIds[conversationId] : undefined;
  const peerReadIndex = React.useMemo(() => {
    if (!peerReadMsgId) return -1;
    return reversedMessages.findIndex((m) => m.id === peerReadMsgId);
  }, [reversedMessages, peerReadMsgId]);

  const mentionFragment = React.useMemo(() => {
    const m = body.match(/(?:^|\s)@([a-zA-Z0-9_]{0,20})$/);
    return m ? m[1] : null;
  }, [body]);

  const mentionSearchQuery = useQuery({
    queryKey: ['mention-users', mentionFragment],
    queryFn: () => socialApi.searchUsers(mentionFragment || 'a', 8),
    enabled: mentionFragment !== null,
    staleTime: 15_000,
  });

  React.useEffect(() => {
    if (!conversationId) return;
    const ws = getWsClient();
    ws.subscribeChannel(conversationId);

    const lastRealMsg = [...messages]
      .reverse()
      .find((m) => m.id && !m.id.startsWith('temp-'));
    if (lastRealMsg?.id && lastRealMsg.id !== lastMarkedReadRef.current) {
      const targetId = lastRealMsg.id;
      lastMarkedReadRef.current = targetId;
      // Clear unread badge across ALL ['conversations', *] cache keys immediately
      queryClient.setQueriesData<Conversation[] | undefined>({ queryKey: ['conversations'] }, (old) =>
        Array.isArray(old)
          ? old.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
          : old
      );
      chatApi
        .markRead(conversationId, targetId)
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ['conversations'] });
        })
        .catch(() => {
          if (lastMarkedReadRef.current === targetId) {
            lastMarkedReadRef.current = null;
          }
        });
    }

    let typingClearTimer: ReturnType<typeof setTimeout> | null = null;
    const clearTypingSoon = () => {
      if (typingClearTimer) clearTimeout(typingClearTimer);
      typingClearTimer = setTimeout(() => {
        setTypingUser(null);
        typingClearTimer = null;
      }, 6000);
    };

    const offTypingUpdate = ws.on(
      'typing.update',
      (p: { conversationId?: string; userId?: string; typing?: boolean }) => {
        if (p?.conversationId === conversationId && p.userId && p.userId !== profile?.userId) {
          if (p.typing) {
            setTypingUser('typing...');
            clearTypingSoon();
          } else {
            if (typingClearTimer) {
              clearTimeout(typingClearTimer);
              typingClearTimer = null;
            }
            setTypingUser(null);
          }
        }
      }
    );
    const offTypingStart = ws.on('typing.start', (p: { conversationId?: string; userId?: string }) => {
      if (p?.conversationId === conversationId && p.userId && p.userId !== profile?.userId) {
        setTypingUser('typing...');
        clearTypingSoon();
      }
    });
    const offTypingStop = ws.on('typing.stop', (p: { conversationId?: string }) => {
      if (p?.conversationId === conversationId) {
        if (typingClearTimer) {
          clearTimeout(typingClearTimer);
          typingClearTimer = null;
        }
        setTypingUser(null);
      }
    });

    return () => {
      if (typingClearTimer) clearTimeout(typingClearTimer);
      offTypingUpdate();
      offTypingStart();
      offTypingStop();
    };
  }, [conversationId, profile?.userId, messages]);

  const jumpedRef = React.useRef<string | null>(null);
  const jumpToMessage = React.useCallback(
    (msgId: string) => {
      const idx = reversedMessages.findIndex((m) => m.id === msgId);
      if (idx >= 0) {
        setFlashMessageId(msgId);
        setTimeout(() => {
          listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.5 });
        }, 120);
        setTimeout(() => setFlashMessageId(null), 1600);
      }
    },
    [reversedMessages]
  );

  React.useEffect(() => {
    if (targetMessageIdParam && messages.length > 0 && jumpedRef.current !== targetMessageIdParam) {
      jumpedRef.current = targetMessageIdParam;
      jumpToMessage(targetMessageIdParam);
    }
  }, [targetMessageIdParam, messages.length, jumpToMessage]);

  const searchMatches = React.useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    if (!threadSearchOpen || !q) return [] as string[];
    const ids: string[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m.deleted && m.body && m.body.toLowerCase().includes(q)) {
        ids.push(m.id);
      }
    }
    return ids;
  }, [messages, threadQuery, threadSearchOpen]);

  React.useEffect(() => {
    setSearchMatchIdx(0);
  }, [threadQuery]);

  React.useEffect(() => {
    if (threadSearchOpen && searchMatches[searchMatchIdx]) {
      jumpToMessage(searchMatches[searchMatchIdx]);
    }
  }, [threadSearchOpen, searchMatchIdx, searchMatches, jumpToMessage]);

  const handleLoadOlder = async () => {
    if (!conversationId || loadingOlder || messages.length === 0) return;
    const oldest = messages[0];
    if (!oldest?.createdAt) return;
    setLoadingOlder(true);
    try {
      const res = await chatApi.listMessages(conversationId, {
        before: oldest.createdAt,
        limit: 40,
      });
      const fetched = res.data || [];
      if (fetched.length === 0 || !res.hasMore) {
        setNoMoreOlder(true);
      }
      if (fetched.length > 0) {
        setOlderMessages((prev) => [...fetched, ...prev]);
      }
    } catch {
      showToast('Could not load older messages', undefined, 'error');
    } finally {
      setLoadingOlder(false);
    }
  };

  const lastMarkedReadRef = React.useRef<string | null>(null);
  const sendMutation = useMutation({
    mutationFn: async (opts: {
      text: string;
      textOverride?: string;
      replyToId?: string | null;
      editingId?: string | null;
      tempId?: string;
      clientId?: string;
    }) => {
      const trimmed = (opts.textOverride ?? opts.text).trim();
      if (!trimmed || !conversationId) return null;
      if (opts.editingId && !opts.textOverride) {
        await chatApi.editMessage(conversationId, opts.editingId, trimmed);
        return { edited: true, id: opts.editingId, body: trimmed };
      }
      const clientId =
        opts.clientId || `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await chatApi.sendMessageHttp(conversationId, trimmed, {
        clientId,
        replyToId: opts.replyToId || undefined,
      });
      return { edited: false, tempId: opts.tempId, message: res?.message };
    },
    onMutate: async (vars) => {
      const trimmed = (vars.textOverride ?? vars.text).trim();
      if (!trimmed || !conversationId || (vars.editingId && !vars.textOverride)) return undefined;
      const clientId =
        vars.clientId || `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tempId = vars.tempId || `temp-${clientId}`;
      const prevBody = body;
      const prevReply = replyTo;
      const nowIso = new Date().toISOString();
      const optimistic: ChatMessage = {
        id: tempId,
        conversationId,
        senderId: profile?.userId || 'me',
        body: trimmed,
        type: 'text',
        clientId,
        replyToId: vars.replyToId || null,
        createdAt: nowIso,
      } as ChatMessage;

      if (!vars.textOverride) {
        setBody('');
        clearDraft(conversationId);
        setReplyTo(null);
      }
      getWsClient().sendTyping(conversationId, false);

      queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
        ['messages', conversationId],
        (old) => ({
          ...(old || {}),
          data: [...(old?.data || []), optimistic],
        })
      );
      queryClient.setQueriesData<Conversation[] | undefined>({ queryKey: ['conversations'] }, (old) =>
        Array.isArray(old)
          ? old.map((c) =>
              c.id === conversationId
                ? {
                    ...c,
                    lastMessageAt: nowIso,
                    lastMessage: {
                      id: tempId,
                      body: trimmed,
                      senderId: profile?.userId || 'me',
                      createdAt: nowIso,
                    },
                  }
                : c
            )
          : old
      );
      pinToBottomRef.current = true;
      setShowScrollBottom(false);
      setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), 40);
      return { tempId, clientId, prevBody, prevReply };
    },
    onSuccess: (res, vars, ctx) => {
      if (!conversationId) return;
      if (res?.edited) {
        setBody('');
        clearDraft(conversationId);
        setEditingMsg(null);
        queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
          ['messages', conversationId],
          (old) =>
            old
              ? {
                  ...old,
                  data: old.data.map((m) =>
                    m.id === res.id ? { ...m, body: res.body, editedAt: new Date().toISOString() } : m
                  ),
                }
              : old
        );
        return;
      }
      const serverMsg = res?.message;
      const tempId = ctx?.tempId;
      if (serverMsg && tempId) {
        queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
          ['messages', conversationId],
          (old) => {
            if (!old) return { data: [serverMsg] };
            const hasTemp = old.data.some((m) => m.id === tempId);
            const hasReal = old.data.some((m) => m.id === serverMsg.id);
            if (hasReal && hasTemp) {
              return { ...old, data: old.data.filter((m) => m.id !== tempId) };
            }
            if (hasTemp) {
              return { ...old, data: old.data.map((m) => (m.id === tempId ? serverMsg : m)) };
            }
            if (!hasReal) {
              return { ...old, data: [...old.data, serverMsg] };
            }
            return old;
          }
        );
        queryClient.setQueriesData<Conversation[] | undefined>(
          { queryKey: ['conversations'] },
          (old) =>
            Array.isArray(old)
              ? old.map((c) =>
                  c.id === conversationId
                    ? {
                        ...c,
                        lastMessageAt: serverMsg.createdAt || c.lastMessageAt,
                        lastMessage: {
                          id: serverMsg.id,
                          body: serverMsg.body ?? '',
                          senderId: serverMsg.senderId || profile?.userId || 'me',
                          createdAt: serverMsg.createdAt || new Date().toISOString(),
                          ...(serverMsg.encrypted ? { encrypted: true } : {}),
                        },
                      }
                    : c
                )
              : old
        );
      }
      if (vars?.textOverride) {
        setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), 60);
      }
    },
    onError: (err: unknown, vars, ctx) => {
      if (conversationId && ctx?.tempId) {
        queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
          ['messages', conversationId],
          (old) => (old ? { ...old, data: old.data.filter((m) => m.id !== ctx.tempId) } : old)
        );
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
        if (!vars?.textOverride && ctx.prevBody) {
          setBody(ctx.prevBody);
        }
        if (ctx.prevReply) setReplyTo(ctx.prevReply);
      }
      showToast(
        'Could not send message',
        err instanceof Error ? err.message : 'Please try again.',
        'error'
      );
    },
  });

  const handleSendPendingSticker = async () => {
    if (!conversationId || !pendingSticker || sendingSticker) return;
    setSendingSticker(true);
    try {
      await chatApi.sendStickerMessage(conversationId, pendingSticker.id, replyTo?.id);
      setPendingSticker(null);
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      pinToBottomRef.current = true;
      setShowScrollBottom(false);
      setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), 120);
    } catch (err: unknown) {
      showToast(
        'Sticker failed',
        err instanceof Error ? err.message : 'Could not send sticker',
        'error'
      );
    } finally {
      setSendingSticker(false);
    }
  };

  const handleSendStickerById = React.useCallback(
    async (stickerId: string) => {
      if (!conversationId || sendingSticker) return;
      setSendingSticker(true);
      try {
        await chatApi.sendStickerMessage(conversationId, stickerId, replyTo?.id);
        setPendingSticker(null);
        setReplyTo(null);
        queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      } catch (err: unknown) {
        showToast(
          'Sticker failed',
          err instanceof Error ? err.message : 'Could not send sticker',
          'error'
        );
      } finally {
        setSendingSticker(false);
      }
    },
    [conversationId, queryClient, replyTo?.id, sendingSticker, showToast]
  );

  const handleReactWithSticker = React.useCallback(
    async (msg: ChatMessage, stickerId: string) => {
      if (!conversationId) return;
      try {
        await chatApi.addReaction(conversationId, msg.id, `sticker:${stickerId}`);
        queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      } catch (err: unknown) {
        showToast(
          'Reaction failed',
          err instanceof Error ? err.message : 'Could not react with sticker',
          'error'
        );
      }
    },
    [conversationId, queryClient, showToast]
  );

  const openHoldForMessage = React.useCallback((item: ChatMessage) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const parsedSticker =
      !item.deleted && (item.kind === 'sticker' || item.body?.includes('"stickerId"'))
        ? parseStickerMessageBody(item.body)
        : null;
    if (parsedSticker) {
      setStickerHold({ sticker: parsedSticker, message: item });
    } else {
      setActionMsg(item);
    }
  }, []);

  const handleShareStickerPack = React.useCallback((payload: ShareStickerPackPayload) => {
    setShareTarget({
      kind: 'sticker_pack',
      packId: payload.packId,
      packName: payload.packName,
      shareCode: payload.shareCode,
      stickerCount: payload.stickerCount,
      coverUrl: payload.coverUrl,
    });
  }, []);

  const handleToggleReaction = async (msg: ChatMessage, emoji: string) => {
    if (!conversationId) return;
    const existing = msg.reactions?.find((r) => r.emoji === emoji);
    const hasReacted = Boolean(existing?.userIds?.includes(profile?.userId || ''));
    try {
      if (hasReacted) {
        await chatApi.removeReaction(conversationId, msg.id, emoji);
      } else {
        await chatApi.addReaction(conversationId, msg.id, emoji);
      }
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    } catch (err: unknown) {
      showToast(
        'Reaction failed',
        err instanceof Error ? err.message : 'Action failed',
        'error'
      );
    }
  };

  const handleTranslate = async (msg: ChatMessage) => {
    const existing = translations[msg.id];
    if (existing?.text) {
      setTranslations((prev) => ({
        ...prev,
        [msg.id]: { ...existing, hidden: !existing.hidden },
      }));
      return;
    }
    setTranslations((prev) => ({ ...prev, [msg.id]: { text: '', loading: true } }));
    try {
      const res = await chatApi.translateMessage(msg.id);
      setTranslations((prev) => ({
        ...prev,
        [msg.id]: { text: res.translatedText, hidden: false, loading: false },
      }));
    } catch (err: unknown) {
      setTranslations((prev) => {
        const copy = { ...prev };
        delete copy[msg.id];
        return copy;
      });
      showToast(
        'Translation unavailable',
        err instanceof Error ? err.message : 'Could not translate message',
        'error'
      );
    }
  };

  const title = conversation ? displayTitle : 'Conversation';

  const isPendingRequest =
    conversation?.isPending ||
    conversation?.requestState === 'pending' ||
    conversation?.request_state === 'pending';

  const isBlocked = Boolean(isDirect && relationshipQuery.data?.blocked);
  const muteState = relationshipQuery.data?.mute || relationshipQuery.data?.muted;
  const isMuted = Boolean(muteState?.messages || muteState?.calls);
  const isOnline = Boolean(peerUserId && onlineUserIds[peerUserId]);
  const isPinned = Boolean(conversationId && pinnedConversationIds.includes(conversationId));
  const detectedUrl = React.useMemo(() => extractFirstUrl(body), [body]);
  const showUrlPreview = Boolean(detectedUrl && detectedUrl !== dismissedUrl);

  const isProtected = false;

  const sheetActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!actionMsg || !conversationId) return [];
    const isSelf = actionMsg.senderId === profile?.userId;
    const isStarred = starredIds.has(actionMsg.id);
    const trans = translations[actionMsg.id];
    const actions: CustomSheetAction[] = [
      {
        label: 'Reply',
        icon: <Reply size={16} color="#71717a" />,
        onPress: () => setReplyTo(actionMsg),
      },
      {
        label: 'Forward',
        icon: <Forward size={16} color="#71717a" />,
        onPress: () => setForwardMsg(actionMsg),
      },
    ];
    if (actionMsg.body && !actionMsg.deleted) {
      actions.push({
        label: 'Share message',
        icon: <Share2 size={16} color="#71717a" />,
        onPress: () => {
          setShareTarget({
            kind: 'message',
            body: actionMsg.body,
            authorName: actionMsg.senderProfile?.name || actionMsg.senderProfile?.username,
          });
        },
      });
      actions.push({
        label: trans?.text && !trans.hidden ? 'Hide translation' : 'Translate message',
        icon: <Languages size={16} color="#71717a" />,
        onPress: () => {
          void handleTranslate(actionMsg);
        },
      });
    }
    actions.push({
      label: isStarred ? 'Unstar message' : 'Star message',
      icon: <Star size={16} color="#f59e0b" />,
      onPress: () => {
        const fn = isStarred ? chatApi.unstarMessage : chatApi.starMessage;
        fn(conversationId, actionMsg.id)
          .then(() => {
            queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
            showToast(isStarred ? 'Unstarred' : 'Message starred');
          })
          .catch((e: Error) => showToast('Star failed', e.message, 'error'));
      },
    });
    if (isGroup && !actionMsg.deleted) {
      actions.push({
        label: actionMsg.pinnedAt ? 'Unpin message' : 'Pin message',
        icon: actionMsg.pinnedAt ? (
          <PinOff size={16} color="#71717a" />
        ) : (
          <Pin size={16} color="#71717a" />
        ),
        onPress: () => {
          const fn = actionMsg.pinnedAt ? chatApi.unpinMessage : chatApi.pinMessage;
          fn(conversationId, actionMsg.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
              queryClient.invalidateQueries({ queryKey: ['chat-pinned', conversationId] });
              showToast(actionMsg.pinnedAt ? 'Message unpinned' : 'Message pinned');
            })
            .catch((e: Error) => showToast('Pin failed', e.message, 'error'));
        },
      });
    }
    if (isSelf && !actionMsg.deleted) {
      actions.push({
        label: 'Edit',
        icon: <Pencil size={16} color="#71717a" />,
        onPress: () => {
          setEditingMsg(actionMsg);
          setBody(actionMsg.body);
        },
      });
      actions.push({
        label: 'Delete',
        destructive: true,
        icon: <Trash2 size={16} color="#ef4444" />,
        onPress: () => {
          chatApi
            .deleteMessage(conversationId, actionMsg.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
            })
            .catch((e: Error) => showToast('Delete failed', e.message, 'error'));
        },
      });
    } else if (!actionMsg.deleted) {
      actions.push({
        label: 'Report message',
        destructive: true,
        icon: <ShieldAlert size={16} color="#ef4444" />,
        onPress: () => setReportTarget({ type: 'message', id: actionMsg.id }),
      });
    }
    return actions;
  }, [actionMsg, conversationId, isGroup, profile?.userId, queryClient, showToast, starredIds, translations]);

  const headerActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!conversationId) return [];
    const out: CustomSheetAction[] = [
      {
        label: isPinned ? 'Unpin conversation' : 'Pin conversation',
        icon: <Pin size={16} color="#71717a" />,
        onPress: () => {
          const next = togglePinConversation(conversationId);
          showToast(next ? 'Conversation pinned' : 'Conversation unpinned');
        },
      },
      {
        label: 'Pinned messages',
        icon: <Pin size={16} color="#f59e0b" />,
        onPress: () => setPinnedModalOpen(true),
      },
      {
        label: 'All starred messages',
        icon: <Star size={16} color="#f59e0b" />,
        onPress: () => router.push('/chat/starred' as never),
      },
    ];
    if (isGroup) {
      out.push({
        label: 'Group settings & members',
        icon: <Settings size={16} color="#71717a" />,
        onPress: () => setGroupSettingsOpen(true),
      });
    }
    if (isDirect && peerUserId) {
      out.push({
        label: 'View profile',
        icon: <UserIcon size={16} color="#71717a" />,
        onPress: () => router.push(`/users/${peerUserId}` as never),
      });
      if (isMuted) {
        out.push({
          label: 'Unmute notifications',
          icon: <Bell size={16} color="#10b981" />,
          onPress: () => {
            chatApi
              .unmuteUser(peerUserId)
              .then(() => {
                queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
                showToast('Notifications unmuted');
              })
              .catch((e: Error) => showToast('Unmute failed', e.message, 'error'));
          },
        });
      } else {
        out.push({
          label: 'Mute notifications',
          icon: <VolumeX size={16} color="#71717a" />,
          onPress: () => setMuteSheetOpen(true),
        });
      }
      out.push({
        label: isBlocked ? 'Unblock user' : 'Block user',
        destructive: !isBlocked,
        icon: <ShieldAlert size={16} color={isBlocked ? '#10b981' : '#ef4444'} />,
        onPress: () => {
          if (isBlocked) {
            chatApi
              .unblockUser(peerUserId)
              .then(() => {
                queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
                showToast('User unblocked');
              })
              .catch((e: Error) => showToast('Unblock failed', e.message, 'error'));
          } else {
            setBlockConfirmOpen(true);
          }
        },
      });
      out.push({
        label: 'Report user',
        destructive: true,
        icon: <ShieldAlert size={16} color="#ef4444" />,
        onPress: () => setReportTarget({ type: 'user', id: peerUserId }),
      });
    }
    return out;
  }, [
    conversationId,
    isBlocked,
    isDirect,
    isGroup,
    isMuted,
    isPinned,
    peerUserId,
    queryClient,
    router,
    showToast,
    togglePinConversation,
  ]);

  const muteActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!peerUserId) return [];
    const apply = (hours: number | null, label: string) => {
      const until =
        hours === null ? null : new Date(Date.now() + hours * 3600 * 1000).toISOString();
      chatApi
        .muteUser(peerUserId, { messages: true, calls: false, until })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
          showToast(label);
        })
        .catch((e: Error) => showToast('Mute failed', e.message, 'error'));
    };
    return [
      { label: 'Mute for 1 hour', onPress: () => apply(1, 'Muted for 1 hour') },
      { label: 'Mute for 8 hours', onPress: () => apply(8, 'Muted for 8 hours') },
      { label: 'Mute for 24 hours', onPress: () => apply(24, 'Muted for 24 hours') },
      { label: 'Mute until unmuted', onPress: () => apply(null, 'Notifications muted') },
    ];
  }, [peerUserId, queryClient, showToast]);

  const subtitle = typingUser
    ? typingUser
    : isGroup
      ? conversation?.memberCount
        ? `${conversation.memberCount} members`
        : 'Group'
      : isOnline
        ? 'Online'
        : 'Offline';

  const lockColor = isProtected ? '#10b981' : '#71717a';

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="bg-light-surface dark:bg-dark-surface">
      <KeyboardShiftView
        mode="screen"
        onKeyboardShow={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
      >
        {/* 1. FLOATING SPLIT-ISLAND HEADER */}
        <View className="px-3 pt-2 pb-2 bg-light-surface dark:bg-dark-surface gap-2">
          <View className="flex-row items-center justify-between gap-2">
            {/* Left Island: Identity Capsule */}
            <View className="flex-row items-center gap-1.5 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/50 rounded-full pl-1.5 pr-3 py-1.5 flex-1 min-w-0">
              <Pressable
                onPress={() => router.back()}
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                accessibilityLabel="Back to Messages"
              >
                <ArrowLeft size={16} color={palette.onSurface} />
              </Pressable>
              <Pressable
                onPress={() => {
                  if (isGroup) setGroupSettingsOpen(true);
                  else if (peerUserId) router.push(`/users/${peerUserId}` as never);
                }}
                className="flex-row items-center gap-2 flex-1 min-w-0"
              >
                <View className="relative">
                  {isGroup ? (
                    <View className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                      <Users size={16} color={palette.onSurfaceVariant} />
                    </View>
                  ) : (
                    <View
                      style={
                        isOnline
                          ? { borderWidth: 2, borderColor: `${shared.storyUnviewed}B3`, borderRadius: 9999, padding: 1 }
                          : undefined
                      }
                    >
                      <Avatar uri={peerAvatarUrl} name={title} size="sm" />
                    </View>
                  )}
                  {isDirect && isOnline && (
                    <View
                      style={{ backgroundColor: shared.storyUnviewed }}
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-light-surface-container-low dark:border-dark-surface-container-low"
                    />
                  )}
                </View>
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-1">
                    <Text
                      className="text-sm font-bold text-light-on-surface dark:text-dark-on-surface shrink"
                      numberOfLines={1}
                    >
                      {title}
                    </Text>
                    {isDirect && peerVerified && (
                      <BadgeCheck size={13} color={shared.infoBlue} />
                    )}
                    {isMuted && <VolumeX size={12} color={palette.onSurfaceVariant} />}
                  </View>
                  <Text
                    style={{
                      color:
                        typingUser || isOnline
                          ? shared.storyUnviewed
                          : palette.onSurfaceVariant,
                    }}
                    className="text-[11px] font-mono"
                    numberOfLines={1}
                  >
                    {subtitle}
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* Right Island: Studio Action Dock */}
            <View className="flex-row items-center gap-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/50 rounded-full p-1">
              <Pressable
                onPress={() => {
                  const start = async () => {
                    if (isDirect && peerUserId) {
                      await useCallStore.getState().startDirectCall(peerUserId, 'audio');
                    } else if (isGroup && conversationId) {
                      await useCallStore.getState().startGroupCall(conversationId, 'audio');
                    }
                  };
                  void start().catch((err: Error) => {
                    showToast('Call Failed', err.message || 'Could not start voice call.', 'error');
                  });
                }}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
                accessibilityLabel="Voice call"
              >
                <Phone size={16} color={palette.onSurfaceVariant} />
              </Pressable>
              <Pressable
                onPress={() => {
                  const start = async () => {
                    if (isDirect && peerUserId) {
                      await useCallStore.getState().startDirectCall(peerUserId, 'video');
                    } else if (isGroup && conversationId) {
                      await useCallStore.getState().startGroupCall(conversationId, 'video');
                    }
                  };
                  void start().catch((err: Error) => {
                    showToast('Video Call Failed', err.message || 'Could not start video call.', 'error');
                  });
                }}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
                accessibilityLabel="Video call"
              >
                <Video size={17} color={palette.onSurfaceVariant} />
              </Pressable>
              <Pressable
                onPress={() => {
                  setThreadSearchOpen((v) => !v);
                  if (threadSearchOpen) setThreadQuery('');
                }}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
                accessibilityLabel="Find in conversation"
              >
                <Search size={16} color={palette.onSurfaceVariant} />
              </Pressable>
              <Pressable
                onPress={() => setHeaderMenuOpen(true)}
                className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
                accessibilityLabel="Conversation menu"
              >
                <MoreVertical size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>

          {/* Thread Context & Pinned Ribbon */}
          {starredIds.size > 0 && (
            <Pressable
              onPress={() => setPinnedModalOpen(true)}
              className="flex-row items-center justify-between gap-2 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant/40 dark:border-dark-outline-variant/40 rounded-md px-3 py-1.5"
            >
              <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                <Pin size={12} color={palette.secondary} />
                <Text
                  className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                  numberOfLines={1}
                >
                  View pinned messages
                </Text>
              </View>
              <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {starredIds.size}★
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        {/* In-Thread Search Bar */}
        {threadSearchOpen && (
          <View className="mx-3 mb-1 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container flex-row items-center gap-2">
            <Search size={14} color={palette.onSurfaceVariant} />
            <TextInput
              value={threadQuery}
              onChangeText={setThreadQuery}
              placeholder="Search in thread..."
              placeholderTextColor={palette.onSurfaceVariant}
              autoFocus
              className="flex-1 text-xs text-light-on-surface dark:text-dark-on-surface py-1"
            />
            {threadQuery.trim().length > 0 && (
              <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {searchMatches.length === 0
                  ? '0'
                  : `${searchMatchIdx + 1}/${searchMatches.length}`}
              </Text>
            )}
            <Pressable
              disabled={searchMatches.length === 0}
              onPress={() =>
                setSearchMatchIdx((i) => (i + 1) % Math.max(searchMatches.length, 1))
              }
              className="p-1"
            >
              <ChevronUp size={16} color={palette.onSurfaceVariant} />
            </Pressable>
            <Pressable
              disabled={searchMatches.length === 0}
              onPress={() =>
                setSearchMatchIdx(
                  (i) => (i - 1 + searchMatches.length) % Math.max(searchMatches.length, 1)
                )
              }
              className="p-1"
            >
              <ChevronDown size={16} color="#71717a" />
            </Pressable>
            <Pressable
              onPress={() => {
                setThreadSearchOpen(false);
                setThreadQuery('');
              }}
              className="p-1"
            >
              <X size={16} color="#71717a" />
            </Pressable>
          </View>
        )}

        {/* Pending Message Request Banner */}
        {isPendingRequest && (
          <View className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex-row items-center justify-between gap-2">
            <Text className="text-xs text-zinc-700 dark:text-zinc-300 flex-1">
              Message request — accept to move into your inbox.
            </Text>
            <View className="flex-row gap-2">
              <Button
                title="Accept"
                size="sm"
                onPress={async () => {
                  await chatApi.acceptRequest(conversationId!);
                  queryClient.invalidateQueries({ queryKey: ['conversations'] });
                  showToast('Request accepted', undefined, 'success');
                }}
              />
              <Button
                title="Decline"
                size="sm"
                variant="outline"
                onPress={async () => {
                  await chatApi.rejectRequest(conversationId!);
                  queryClient.invalidateQueries({ queryKey: ['conversations'] });
                  router.back();
                }}
              />
            </View>
          </View>
        )}

        {/* Blocked Banner */}
        {isBlocked && (
          <View className="px-4 py-2.5 border-b border-red-500/30 bg-red-500/10 flex-row items-center justify-between gap-2">
            <Text className="text-xs text-red-500 flex-1">
              You blocked this user. Unblock to send messages.
            </Text>
            <Button
              title="Unblock"
              size="sm"
              variant="outline"
              onPress={() => {
                if (!peerUserId) return;
                chatApi
                  .unblockUser(peerUserId)
                  .then(() => {
                    queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
                    showToast('User unblocked');
                  })
                  .catch((e: Error) => showToast('Unblock failed', e.message, 'error'));
              }}
            />
          </View>
        )}

        {chatActiveCall && (
          <Pressable
            onPress={() => void handleJoinChatActiveCall()}
            className="mx-3 mt-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 flex-row items-center justify-between gap-3 active:opacity-85"
          >
            <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
              <View className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <View className="flex-1 min-w-0">
                <Text className="text-xs font-semibold text-emerald-600 dark:text-emerald-400" numberOfLines={1}>
                  {chatActiveCall.state === 'ringing'
                    ? chatActiveCall.calleeId === profile?.userId
                      ? 'Incoming call'
                      : 'Ringing…'
                    : `${chatActiveCall.mode === 'video' ? 'Video' : 'Voice'} call in progress`}
                </Text>
                <Text className="text-[11px] text-zinc-500 dark:text-zinc-400" numberOfLines={1}>
                  {chatActiveCall.state === 'ringing' && chatActiveCall.calleeId === profile?.userId
                    ? 'Tap to answer or decline'
                    : 'Tap to rejoin call'}
                </Text>
              </View>
            </View>
            <View className="rounded-full bg-emerald-600 px-3 py-1">
              <Text className="text-[11px] font-semibold text-white">
                {chatActiveCall.state === 'ringing' && chatActiveCall.calleeId === profile?.userId
                  ? 'Answer'
                  : 'Rejoin'}
              </Text>
            </View>
          </Pressable>
        )}

        {/* Messages Area + Floating Latest Button */}
        <View className="flex-1 relative">
          {messagesQuery.isLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={reversedMessages}
              inverted
              keyExtractor={(m) => m.id || m.clientId || String(Math.random())}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              contentContainerClassName="px-3 py-3"
              onScrollToIndexFailed={() => undefined}
              onScrollBeginDrag={() => {
                pinToBottomRef.current = false;
              }}
              onScroll={(e) => {
                const distFromBottom = e.nativeEvent.contentOffset.y;
                setShowScrollBottom(distFromBottom > 240);
                if (distFromBottom < 48) {
                  pinToBottomRef.current = true;
                }
              }}
              scrollEventThrottle={120}
              ListFooterComponent={
                !noMoreOlder && messages.length >= 40 ? (
                  <View className="items-center pb-2">
                    <Pressable
                      disabled={loadingOlder}
                      onPress={() => void handleLoadOlder()}
                      className="px-3 py-1 rounded-full bg-zinc-200 dark:bg-zinc-800"
                    >
                      <Text className="text-xs text-zinc-700 dark:text-zinc-300">
                        {loadingOlder ? 'Loading...' : 'Load older messages'}
                      </Text>
                    </Pressable>
                  </View>
                ) : undefined
              }
              renderItem={({ item, index }) => {
                const isSelf = item.senderId === profile?.userId;
                const time = item.createdAt ? format(new Date(item.createdAt), 'h:mm a') : '';
                const prev = index < reversedMessages.length - 1 ? reversedMessages[index + 1] : null;
                const next = index > 0 ? reversedMessages[index - 1] : null;

                const currentDay = item.createdAt ? item.createdAt.slice(0, 10) : '';
                const prevDay = prev?.createdAt ? prev.createdAt.slice(0, 10) : '';
                const nextDay = next?.createdAt ? next.createdAt.slice(0, 10) : '';
                const showDayDivider = Boolean(currentDay && currentDay !== prevDay);
                const showUnreadDivider = Boolean(
                  unreadBoundaryIdRef.current && item.id === unreadBoundaryIdRef.current
                );

                const itemMs = item.createdAt ? new Date(item.createdAt).getTime() : 0;
                const prevMs = prev?.createdAt ? new Date(prev.createdAt).getTime() : 0;
                const nextMs = next?.createdAt ? new Date(next.createdAt).getTime() : 0;

                const samePrevCluster = Boolean(
                  prev &&
                    item.kind !== 'system' &&
                    prev.kind !== 'system' &&
                    prev.senderId === item.senderId &&
                    !showDayDivider &&
                    !showUnreadDivider &&
                    Math.abs(itemMs - prevMs) < 5 * 60 * 1000
                );

                const sameNextCluster = Boolean(
                  next &&
                    item.kind !== 'system' &&
                    next.kind !== 'system' &&
                    next.senderId === item.senderId &&
                    currentDay === nextDay &&
                    (!unreadBoundaryIdRef.current || next.id !== unreadBoundaryIdRef.current) &&
                    Math.abs(nextMs - itemMs) < 5 * 60 * 1000
                );

                const isLastInCluster = !sameNextCluster;
                const showGroupSenderName = isGroup && !isSelf && !samePrevCluster;
                const senderLabel =
                  item.senderProfile?.name || item.senderProfile?.username || 'Member';
                const peerClusterAvatar = isDirect
                  ? peerAvatarUrl
                  : item.senderProfile?.avatarUrl;
                const peerClusterName = isDirect ? title : senderLabel;
                const isHighlighted = flashMessageId === item.id;
                const isStarred = starredIds.has(item.id);
                const translation = translations[item.id];
                const mentionsMe = Boolean(
                  profile?.userId && item.mentions?.includes(profile.userId)
                );
                const isReadByPeer = Boolean(
                  isSelf && peerReadIndex >= 0 && index >= peerReadIndex
                );

                if (item.kind === 'system') {
                  return (
                    <View className="items-center my-2 px-3">
                      <MessageRichBody message={item} isSelf={false} />
                    </View>
                  );
                }

                return (
                  <View className={samePrevCluster ? 'mt-0.5' : 'mt-2.5'}>
                    {showDayDivider && (
                      <View className="items-center my-2.5">
                        <View className="px-3 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-900">
                          <Text className="text-[11px] font-medium text-zinc-500">
                            {formatDayLabel(item.createdAt)}
                          </Text>
                        </View>
                      </View>
                    )}

                    {showUnreadDivider && (
                      <View className="flex-row items-center gap-2 my-2">
                        <View className="w-2 h-2 rounded-full bg-light-error dark:bg-dark-error" />
                        <Text className="text-[10px] font-mono font-semibold uppercase tracking-wider text-light-error dark:text-dark-error">
                          New messages
                        </Text>
                        <View className="flex-1 h-[1px] bg-light-error/40 dark:bg-dark-error/40" />
                      </View>
                    )}

                    <View
                      className={`flex-row items-end ${isSelf ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isSelf && (
                        <View className="w-7 mr-2 items-center justify-end">
                          {isLastInCluster ? (
                            <Avatar
                              uri={peerClusterAvatar}
                              name={peerClusterName}
                              size="sm"
                            />
                          ) : null}
                        </View>
                      )}

                      <View className={`flex-1 ${isSelf ? 'items-end' : 'items-start'}`}>
                        {(showGroupSenderName || item.isBot || item.kind === 'bot') && (
                          <View className="flex-row items-center gap-1.5 ml-1 mb-0.5">
                            <Text className="text-[11px] font-medium text-zinc-500">
                              {item.botName || senderLabel}
                            </Text>
                            {(item.isBot || item.kind === 'bot') && (
                              <View className="rounded bg-indigo-600 px-1.5 py-0.5">
                                <Text className="text-[9px] font-bold text-white uppercase">[BOT]</Text>
                              </View>
                            )}
                          </View>
                        )}

                        <GestureDetector
                          gesture={Gesture.Pan()
                            .activeOffsetX([-24, 24])
                            .onEnd((e) => {
                              if (e.translationX > 65) {
                                runOnJS(handleSwipeReply)(item);
                              } else if (e.translationX < -65) {
                                runOnJS(handleSwipeForward)(item);
                              }
                            })}
                        >
                        <Pressable
                          onLongPress={() => openHoldForMessage(item)}
                          className={`max-w-[85%] py-0.5 ${
                            isSelf
                              ? 'border-r-2 border-light-on-surface-variant dark:border-dark-on-surface-variant pr-3 items-end'
                              : mentionsMe || isHighlighted
                                ? 'border-l-2 border-light-secondary dark:border-dark-secondary pl-3'
                                : 'border-l-2 border-light-outline dark:border-dark-outline pl-3'
                          }`}
                        >
                          {item.forwardedFrom && (
                            <View className="flex-row items-center gap-1 mb-0.5 opacity-70">
                              <Forward size={10} color="#71717a" />
                              <Text className="text-[10px] italic text-zinc-400">
                                Forwarded
                              </Text>
                            </View>
                          )}

                          {item.replyTo && (
                            <Pressable
                              onPress={() => item.replyTo?.id && jumpToMessage(item.replyTo.id)}
                              className="border-l-2 border-zinc-400 pl-2 mb-1 opacity-80"
                            >
                              <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
                                {item.replyTo.deleted
                                  ? '(deleted)'
                                  : formatMessagePreview(item.replyTo.body)}
                              </Text>
                            </Pressable>
                          )}

                          <MessageRichBody
                            message={item}
                            isSelf={false}
                            peerId={isDirect ? peerUserId : undefined}
                            highlightQuery={threadSearchOpen ? threadQuery : undefined}
                            onStickerPress={(st) => setStickerHold({ sticker: st, message: item })}
                            onStickerLongPress={() => openHoldForMessage(item)}
                          />

                          {translation?.loading && (
                            <Text className="text-[11px] text-zinc-400 italic mt-1">
                              Translating...
                            </Text>
                          )}
                          {translation?.text && !translation.hidden && (
                            <View className="mt-1.5 pt-1 border-t border-zinc-500/30">
                              <Text className="text-xs text-zinc-700 dark:text-zinc-200">
                                {translation.text}
                              </Text>
                            </View>
                          )}

                          <View className="flex-row items-center justify-end gap-1 mt-0.5">
                            {Boolean(item.pinnedAt) && <Pin size={10} color="#f59e0b" />}
                            {isStarred && <Star size={10} color="#f59e0b" fill="#f59e0b" />}
                            {item.encrypted && <Lock size={10} color="#10b981" />}
                            {item.editedAt && (
                              <Text className="text-[10px] text-zinc-400">(edited)</Text>
                            )}
                            <Text className="text-[10px] text-zinc-400">{time}</Text>
                            {isSelf &&
                              (isReadByPeer || item.status === 'read' ? (
                                <CheckCheck size={12} color="#0ea5e9" />
                              ) : item.status === 'delivered' ? (
                                <CheckCheck size={12} color="#71717a" />
                              ) : (
                                <Check size={12} color="#71717a" />
                              ))}
                          </View>
                        </Pressable>
                        </GestureDetector>

                        {Boolean(item.reactions && item.reactions.length > 0) && (
                          <View className="flex-row flex-wrap gap-1 mt-1">
                            {item.reactions!.map((rx) => {
                              const mine = rx.userIds?.includes(profile?.userId || '');
                              return (
                                <Pressable
                                  key={rx.emoji}
                                  onPress={() => void handleToggleReaction(item, rx.emoji)}
                                  className={`flex-row items-center gap-1 px-2 py-0.5 rounded-full border ${
                                    mine
                                      ? 'border-blue-500/50 bg-blue-500/15'
                                      : 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900'
                                  }`}
                                >
                                  {rx.stickerUrl ? (
                                    <Image
                                      source={{ uri: normalizeMediaUrl(rx.stickerUrl, serverConfig) }}
                                      className="w-4 h-4 rounded"
                                      resizeMode="contain"
                                    />
                                  ) : (
                                    <Text className="text-xs">
                                      {rx.emoji.startsWith('sticker:')
                                        ? `:${rx.stickerName || 'sticker'}:`
                                        : rx.emoji}
                                    </Text>
                                  )}
                                  <Text className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                                    {rx.count}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              }}
            />
          )}

          {showScrollBottom && (
            <Pressable
              onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
              className="absolute bottom-3 right-4 flex-row items-center gap-1.5 rounded-full bg-light-surface-container-high/95 dark:bg-dark-surface-container-high/95 px-3 py-1.5 shadow-lg"
            >
              <ArrowDown size={14} color={palette.onSurface} />
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Latest
              </Text>
            </Pressable>
          )}
        </View>

        {/* 3. FULL-WIDTH BORDERLESS COMPOSE DECK */}
        <View className="bg-light-surface dark:bg-dark-surface">
          {/* / Slash Command autocomplete & options */}
          {!editingMsg && !isBlocked && (
            <SlashCommandBar
              conversationId={conversationId}
              body={body}
              isEncrypted={false}
              onClearText={() => {
                setBody('');
                if (conversationId) clearDraft(conversationId);
              }}
            />
          )}

          {/* @mention autocomplete */}
          {mentionFragment !== null &&
            (mentionSearchQuery.data || []).length > 0 &&
            !isBlocked && (
              <View className="mx-3 mb-2 rounded-xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
                {(mentionSearchQuery.data || []).slice(0, 4).map((u) => (
                  <Pressable
                    key={u.userId}
                    onPress={() => {
                      const next = body.replace(/@[a-zA-Z0-9_]*$/, `@${u.username} `);
                      setBody(next);
                      if (conversationId) setDraft(conversationId, next);
                    }}
                    className="flex-row items-center gap-2.5 px-3 py-2 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30"
                  >
                    <Avatar uri={u.avatarUrl} name={u.name || u.username} size="sm" />
                    <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {u.name || u.username}
                    </Text>
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      @{u.username}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

          {showUrlPreview && detectedUrl && (
            <View className="mx-3 mb-2 flex-row items-center justify-between bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-1.5 rounded-lg">
              <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                <Link2 size={13} color={shared.infoBlue} />
                <Text style={{ color: shared.infoBlue }} className="text-xs flex-1" numberOfLines={1}>
                  {detectedUrl}
                </Text>
              </View>
              <Pressable onPress={() => setDismissedUrl(detectedUrl)}>
                <X size={14} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          )}

          {/* Pending Sticker Preview matching Web */}
          {pendingSticker && !editingMsg && (
            <View className="mx-3 mb-2 flex-row items-center justify-between rounded-xl border border-light-outline-variant/40 dark:border-dark-outline-variant/40 bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2 gap-2">
              <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                <Image
                  source={{ uri: normalizeMediaUrl(pendingSticker.fileUrl, serverConfig) }}
                  className="w-11 h-11 rounded-lg bg-light-surface-container dark:bg-dark-surface-container"
                  resizeMode="contain"
                />
                <View className="flex-1 min-w-0">
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface" numberOfLines={1}>
                    :{pendingSticker.name}:
                  </Text>
                  <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Ready to send sticker
                  </Text>
                </View>
              </View>
              <Button
                title={sendingSticker ? 'Sending...' : 'Send sticker'}
                size="sm"
                loading={sendingSticker}
                onPress={() => void handleSendPendingSticker()}
              />
              <Pressable onPress={() => setPendingSticker(null)} className="p-1">
                <X size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          )}

          {(replyTo || editingMsg) && (
            <View className="bg-light-surface-container dark:bg-dark-surface-container px-4 py-1.5 flex-row items-center justify-between gap-2">
              <Text
                style={{ color: palette.secondary }}
                className="text-xs font-medium flex-1"
                numberOfLines={1}
              >
                {editingMsg
                  ? `Editing: ${editingMsg.body}`
                  : `Replying: ${formatMessagePreview(replyTo?.body)}`}
              </Text>
              <Pressable
                onPress={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                }}
              >
                <X size={14} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          )}

          {uploadProgress && (
            <View className="mx-3 mb-2 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 px-3 py-2.5 gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text
                  numberOfLines={1}
                  className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex-1 mr-2"
                >
                  {uploadProgress.label}
                </Text>
                <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {uploadProgress.percent}%
                  {uploadProgress.total > 0
                    ? ` · ${(uploadProgress.sent / (1024 * 1024)).toFixed(1)} / ${(uploadProgress.total / (1024 * 1024)).toFixed(1)} MB`
                    : ''}
                </Text>
              </View>
              <View className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <View
                  className="h-full rounded-full bg-indigo-500"
                  style={{ width: `${Math.max(3, Math.min(100, uploadProgress.percent))}%` }}
                />
              </View>
            </View>
          )}

          {!editingMsg && !isBlocked && (
            <MentionSuggestionsBar
              text={body}
              onSelectUsername={(next) => {
                setBody(next);
                if (conversationId) setDraft(conversationId, next);
              }}
            />
          )}

          {/* Full-Width Borderless Typing Surface */}
          <View className="rounded-t-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 px-4 pt-3 pb-3 gap-2">
            {/* Tier 1: 100% Full-Width Typing Field (hidden while recording a voice note) */}
            {!isRecordingVoice && (
              <TextInput
                editable={!isBlocked}
                value={body}
                onChangeText={(val) => {
                  setBody(val);
                  if (conversationId) {
                    if (!editingMsg) setDraft(conversationId, val);
                    getWsClient().sendTyping(conversationId, val.trim().length > 0);
                  }
                }}
                placeholder={
                  isBlocked
                    ? 'Unblock contact to send messages'
                    : `Message ${title} or /commands...`
                }
                placeholderTextColor={palette.onSurfaceVariant}
                multiline
                textAlignVertical="top"
                className="min-h-[56px] max-h-36 text-[15px] text-light-on-surface dark:text-dark-on-surface py-1"
              />
            )}

            {/* Tier 2: Utility & Send Row */}
            <View className="flex-row items-center justify-between gap-2">
              {!isRecordingVoice && (
              <View className="flex-row items-center gap-3">
                {!editingMsg && !isBlocked && (
                  <>
                    <Pressable
                      onPress={() => setAttachSheetOpen(true)}
                      className="flex-row items-center gap-1 py-1 active:opacity-75"
                      accessibilityLabel="Share media or location"
                    >
                      <Plus size={16} color={palette.onSurfaceVariant} />
                      <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Attach
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setStickerOpen(true)}
                      className="p-1 active:opacity-75"
                      accessibilityLabel="Stickers"
                    >
                      <Sticker size={17} color={palette.onSurfaceVariant} />
                    </Pressable>
                    <Pressable
                      onPress={() => setEmojiPickerOpen(true)}
                      className="p-1 active:opacity-75"
                      accessibilityLabel="Insert emoji"
                    >
                      <SmilePlus size={17} color={palette.onSurfaceVariant} />
                    </Pressable>
                  </>
                )}
              </View>
              )}

              <View className={isRecordingVoice ? 'flex-1 flex-row items-center' : 'flex-row items-center gap-2'}>
                {!isBlocked && !editingMsg && !body.trim() && (
                  <VoiceNoteRecorder
                    disabled={isBlocked}
                    onRecordingChange={setIsRecordingVoice}
                    onSend={async ({ uri, fileSize, mimeType }) => {
                      setUploadProgress({
                        label: 'Uploading voice note…',
                        sent: 0,
                        total: fileSize,
                        percent: 0,
                      });
                      try {
                        await uploadMobileChatMedia({
                          uri,
                          fileSize,
                          mimeType,
                          isEncrypted: false,
                          conversationId: conversationId || '',
                          replyToId: replyTo?.id,
                          onProgress: (p) => {
                            setUploadProgress({
                              label: p.percent >= 100 ? 'Finishing…' : 'Uploading voice note…',
                              sent: p.sent,
                              total: p.total || fileSize,
                              percent: p.percent,
                            });
                          },
                        });
                        setReplyTo(null);
                        void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
                        void queryClient.invalidateQueries({ queryKey: ['conversations'] });
                      } finally {
                        setUploadProgress(null);
                      }
                    }}
                  />
                )}
                {!isRecordingVoice && (
                <Pressable
                  disabled={isBlocked || !body.trim() || sendMutation.isPending}
                onPress={() => {
                  const text = body.trim();
                  if (!text) return;
                  const clientId = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                  sendMutation.mutate({
                    text,
                    replyToId: replyTo?.id ?? null,
                    editingId: editingMsg?.id ?? null,
                    clientId,
                    tempId: `temp-${clientId}`,
                  });
                }}
                className={`px-4 py-1.5 rounded-full flex-row items-center gap-1 ${
                  !isBlocked && body.trim()
                    ? 'bg-light-primary dark:bg-dark-primary'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    !isBlocked && body.trim()
                      ? 'text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Send
                </Text>
                <ArrowUp
                  size={13}
                  color={!isBlocked && body.trim() ? palette.onPrimary : palette.onSurfaceVariant}
                />
              </Pressable>
                )}
              </View>
            </View>
          </View>
        </View>
      </KeyboardShiftView>

      <ActionSheetModal
        visible={Boolean(actionMsg)}
        title="Message actions"
        headerContent={
          actionMsg && !actionMsg.deleted ? (
            <View className="flex-row items-center justify-between rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-2">
              {CHAT_QUICK_REACTIONS.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    const target = actionMsg;
                    setActionMsg(null);
                    void handleToggleReaction(target, emoji);
                  }}
                  className="w-10 h-10 rounded-full items-center justify-center active:bg-zinc-200 dark:active:bg-zinc-800"
                >
                  <Text className="text-xl">{emoji}</Text>
                </Pressable>
              ))}
            </View>
          ) : null
        }
        actions={sheetActions}
        onClose={() => setActionMsg(null)}
      />

      <ActionSheetModal
        visible={attachSheetOpen}
        title="Share"
        actions={[
          {
            label: 'Upload photo or video',
            icon: <ImageIcon size={16} color="#8b5cf6" />,
            onPress: async () => {
              const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
              if (!perm.granted) {
                showToast('Permission needed', 'Allow photo library access to upload media.', 'error');
                return;
              }
              const picked = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images', 'videos'],
                quality: 0.9,
              });
              if (picked.canceled || !picked.assets?.[0]) return;
              const asset = picked.assets[0];
              const isVideoAsset = asset.type === 'video' || Boolean(asset.mimeType?.startsWith('video/'));
              const totalSize = asset.fileSize || 0;
              setUploadProgress({
                label: isVideoAsset ? 'Uploading video…' : 'Uploading photo…',
                sent: 0,
                total: totalSize,
                percent: 0,
              });
              try {
                await uploadMobileChatMedia({
                  uri: asset.uri,
                  fileSize: asset.fileSize || 1024,
                  mimeType: asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
                  isEncrypted: false,
                  conversationId: conversationId || '',
                  replyToId: replyTo?.id,
                  onProgress: (p) => {
                    setUploadProgress({
                      label:
                        p.percent >= 100
                          ? 'Finishing…'
                          : isVideoAsset
                            ? 'Uploading video…'
                            : 'Uploading photo…',
                      sent: p.sent,
                      total: p.total || totalSize,
                      percent: p.percent,
                    });
                  },
                });
                queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
                queryClient.invalidateQueries({ queryKey: ['conversations'] });
              } catch (err: any) {
                showToast('Upload failed', err?.message || 'Could not upload media', 'error');
              } finally {
                setUploadProgress(null);
              }
            },
          },
          {
            label: 'Send current location',
            icon: <MapPin size={16} color="#3b82f6" />,
            onPress: () => {
              setLocationMode('static');
              setLocationModalOpen(true);
            },
          },
          {
            label: 'Share live location',
            icon: <Navigation size={16} color="#10b981" />,
            onPress: () => {
              setLocationMode('live');
              setLocationModalOpen(true);
            },
          },
        ]}
        onClose={() => setAttachSheetOpen(false)}
      />

      <ActionSheetModal
        visible={headerMenuOpen}
        title={title}
        actions={headerActions}
        onClose={() => setHeaderMenuOpen(false)}
      />

      <ActionSheetModal
        visible={muteSheetOpen}
        title="Mute Notifications"
        actions={muteActions}
        onClose={() => setMuteSheetOpen(false)}
      />

      {/* Pinned Messages Modal */}
      <Modal
        visible={pinnedModalOpen}
        animationType="slide"
        onRequestClose={() => setPinnedModalOpen(false)}
      >
        <View className="flex-1 bg-zinc-50 dark:bg-zinc-950">
          <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Pinned Messages
            </Text>
            <Pressable onPress={() => setPinnedModalOpen(false)} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>
          {pinnedQuery.isLoading ? (
            <View className="py-12 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <FlatList
              data={pinnedQuery.data?.data || []}
              keyExtractor={(m) => m.id}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              ListEmptyComponent={
                <View className="py-16 items-center px-6">
                  <Text className="text-xs text-zinc-500">
                    No pinned messages in this conversation.
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setPinnedModalOpen(false);
                    jumpToMessage(item.id);
                  }}
                  className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                >
                  <Text className="text-sm text-zinc-900 dark:text-zinc-100">
                    {item.body}
                  </Text>
                  <Text className="text-[11px] text-zinc-500 mt-1">
                    {item.createdAt ? format(new Date(item.createdAt), 'MMM d, h:mm a') : ''}
                  </Text>
                </Pressable>
              )}
            />
          )}
        </View>
      </Modal>

      <StickerPickerModal
        visible={stickerOpen}
        onSelectSticker={(s) => setPendingSticker(s)}
        onClose={() => setStickerOpen(false)}
      />

      <StickerHoldModal
        visible={Boolean(stickerHold)}
        sticker={stickerHold?.sticker ?? null}
        message={stickerHold?.message ?? null}
        canPin={isGroup}
        isStarred={Boolean(stickerHold?.message && starredIds.has(stickerHold.message.id))}
        onReply={(msg) => setReplyTo(msg)}
        onForward={(msg) => setForwardMsg(msg)}
        onToggleReaction={(msg, emoji) => {
          void handleToggleReaction(msg, emoji);
        }}
        onToggleStar={(msg) => {
          if (!conversationId) return;
          const isSt = starredIds.has(msg.id);
          const fn = isSt ? chatApi.unstarMessage : chatApi.starMessage;
          fn(conversationId, msg.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['chat-starred'] });
              showToast(isSt ? 'Unstarred' : 'Message starred');
            })
            .catch((e: Error) => showToast('Star failed', e.message, 'error'));
        }}
        onTogglePin={(msg) => {
          if (!conversationId) return;
          const fn = msg.pinnedAt ? chatApi.unpinMessage : chatApi.pinMessage;
          fn(conversationId, msg.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
              queryClient.invalidateQueries({ queryKey: ['chat-pinned', conversationId] });
              showToast(msg.pinnedAt ? 'Message unpinned' : 'Message pinned');
            })
            .catch((e: Error) => showToast('Pin failed', e.message, 'error'));
        }}
        onDeleteMessage={(msg) => {
          if (!conversationId) return;
          chatApi
            .deleteMessage(conversationId, msg.id)
            .then(() => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }))
            .catch((e: Error) => showToast('Delete failed', e.message, 'error'));
        }}
        onReportMessage={(msg) => setReportTarget({ type: 'message', id: msg.id })}
        onSendSticker={handleSendStickerById}
        onReactWithSticker={handleReactWithSticker}
        onSharePack={handleShareStickerPack}
        onClose={() => setStickerHold(null)}
      />

      <EmojiPickerModal
        visible={emojiPickerOpen}
        onSelect={(emoji) => {
          const insertion = `${body && !body.endsWith(' ') ? ' ' : ''}${emoji} `;
          const next = `${body}${insertion}`;
          setBody(next);
          if (conversationId && !editingMsg) setDraft(conversationId, next);
        }}
        onClose={() => setEmojiPickerOpen(false)}
      />

      {conversationId && (
        <LocationShareModal
          visible={locationModalOpen}
          conversationId={conversationId}
          initialMode={locationMode}
          onClose={() => setLocationModalOpen(false)}
        />
      )}

      <ForwardMessageModal
        message={forwardMsg}
        onClose={() => setForwardMsg(null)}
      />

      {conversation && isGroup && (
        <GroupSettingsModal
          visible={groupSettingsOpen}
          conversation={conversation}
          onLeftGroup={() => router.back()}
          onClose={() => setGroupSettingsOpen(false)}
        />
      )}

      <ReportPostModal
        targetType={reportTarget?.type || 'message'}
        targetId={reportTarget?.id || null}
        title={reportTarget?.type === 'user' ? 'Report user' : 'Report message'}
        onClose={() => setReportTarget(null)}
      />

      <ConfirmModal
        visible={blockConfirmOpen}
        title={`Block ${title}?`}
        message="They will no longer be able to send you messages or start calls with you."
        confirmLabel="Block"
        destructive
        onConfirm={() => {
          if (!peerUserId) return;
          chatApi
            .blockUser(peerUserId)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
              showToast('User blocked');
            })
            .catch((e: Error) => showToast('Block failed', e.message, 'error'));
        }}
        onClose={() => setBlockConfirmOpen(false)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Screen>
  );
}
