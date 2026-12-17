import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Film,
  Hash,
  Layers,
  Megaphone,
  MessageCircle,
  MessageSquare,
  QrCode,
  Radio,
  Search,
  Send,
  Share2,
  Sparkles,
  Sticker,
  User,
  Users,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { chatApi } from '@/lib/chat-api';
import { reelsApi } from '@/lib/reels-api';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import {
  buildExternalSharePayload,
  buildInAppChatMessage,
  buildShareLink,
  normalizeShareUrl,
  type ShareTarget,
} from '@/lib/share-utils';
import { useConversationDisplay } from '@/hooks/useUser';
import { useServerStore } from '@/stores/server-store';
import type { Conversation, Space, SpaceChannel } from '@/types';

export interface ShareSheetModalProps {
  target: ShareTarget | null;
  onClose: () => void;
  onOpenQr?: () => void;
}

type ShareDestTab = 'chats' | 'servers';

function TargetPreviewHeader({
  target,
  canonicalUrl,
}: {
  target: ShareTarget;
  canonicalUrl: string;
}) {
  const serverConfig = useServerStore((s) => s.config);
  const rawThumb =
    target.kind === 'post' || target.kind === 'reel'
      ? target.thumbnailUrl
      : target.kind === 'sticker_pack'
        ? target.coverUrl
        : undefined;
  const thumb = rawThumb ? normalizeShareUrl(rawThumb, rawThumb, serverConfig) : undefined;
  const avatar = target.kind === 'profile' ? target.avatarUrl : undefined;

  const meta = (() => {
    switch (target.kind) {
      case 'reel':
        return {
          badge: 'Reel',
          title: `@${target.authorUsername || 'creator'}`,
          subtitle: target.previewText || 'Watch Reel on Nebron',
          icon: <Film size={18} color="#3b82f6" />,
        };
      case 'post':
        return {
          badge: 'Post',
          title: target.authorName || `@${target.authorUsername || 'user'}`,
          subtitle: target.previewText || canonicalUrl,
          icon: <FileText size={18} color="#3b82f6" />,
        };
      case 'space_invite':
        return {
          badge: `Server Invite · ${target.code}`,
          title: target.spaceName,
          subtitle: canonicalUrl,
          icon: <Layers size={18} color="#10b981" />,
        };
      case 'group_invite':
        return {
          badge: `Group Invite · ${target.code}`,
          title: target.groupName,
          subtitle: canonicalUrl,
          icon: <Users size={18} color="#3b82f6" />,
        };
      case 'profile':
        return {
          badge: 'Profile',
          title: target.name || `@${target.username}`,
          subtitle: `@${target.username} · ${canonicalUrl}`,
          icon: <User size={18} color="#3b82f6" />,
        };
      case 'story':
        return {
          badge: 'Story',
          title: `@${target.username}'s Story`,
          subtitle: target.caption || canonicalUrl,
          icon: <Sparkles size={18} color="#f59e0b" />,
        };
      case 'comment':
        return {
          badge: 'Comment',
          title: target.authorUsername ? `@${target.authorUsername}` : 'Comment',
          subtitle: target.body,
          icon: <MessageCircle size={18} color="#3b82f6" />,
        };
      case 'live':
        return {
          badge: 'Live Stream',
          title: target.title,
          subtitle: target.hostUsername ? `@${target.hostUsername} · ${canonicalUrl}` : canonicalUrl,
          icon: <Radio size={18} color="#ef4444" />,
        };
      case 'sticker_pack':
        return {
          badge: `Sticker Pack${target.stickerCount !== undefined ? ` · ${target.stickerCount} stickers` : ''}`,
          title: target.packName,
          subtitle: canonicalUrl,
          icon: <Sticker size={18} color="#3b82f6" />,
        };
      case 'message':
        return {
          badge: 'Message',
          title: target.authorName || 'Chat Message',
          subtitle: target.body,
          icon: <MessageSquare size={18} color="#71717a" />,
        };
    }
  })();

  return (
    <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/90 p-3 flex-row items-center gap-3">
      {thumb ? (
        <Image source={{ uri: thumb }} className="w-12 h-12 rounded-xl bg-zinc-800" resizeMode="cover" />
      ) : avatar ? (
        <Avatar uri={avatar} name={meta.title} size="md" />
      ) : (
        <View className="w-11 h-11 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 items-center justify-center">
          {meta.icon}
        </View>
      )}
      <View className="flex-1 min-w-0">
        <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
          {meta.badge}
        </Text>
        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
          {meta.title}
        </Text>
        <Text className="text-xs text-zinc-500 mt-0.5" numberOfLines={1}>
          {meta.subtitle}
        </Text>
      </View>
    </View>
  );
}

function ShareChatRow({
  conversation,
  searchQuery,
  sent,
  sending,
  onSend,
}: {
  conversation: Conversation;
  searchQuery: string;
  sent: boolean;
  sending: boolean;
  onSend: (recipientLabel: string) => void;
}) {
  const { title, avatarUrl } = useConversationDisplay(conversation);
  if (searchQuery && !title.toLowerCase().includes(searchQuery)) {
    return null;
  }

  return (
    <View className="flex-row items-center justify-between py-2.5 border-b border-zinc-100 dark:border-zinc-900 gap-3">
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <Avatar uri={avatarUrl} name={title} size="sm" />
        <View className="flex-1 min-w-0">
          <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
            {title}
          </Text>
          <Text className="text-[11px] text-zinc-500">
            {conversation.kind === 'group' ? 'Group Chat' : 'Direct Message'}
          </Text>
        </View>
      </View>

      <Pressable
        disabled={sent || sending}
        onPress={() => onSend(title)}
        className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
          sent
            ? 'bg-emerald-500/15 border border-emerald-500/30'
            : 'bg-zinc-900 dark:bg-zinc-100'
        }`}
      >
        {sending ? (
          <ActivityIndicator size="small" color="#3b82f6" />
        ) : sent ? (
          <>
            <Check size={13} color="#10b981" />
            <Text className="text-xs font-semibold text-emerald-500">Sent</Text>
          </>
        ) : (
          <>
            <Send size={12} color="#3b82f6" />
            <Text className="text-xs font-semibold text-white dark:text-zinc-950">Send</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

function ServerChannelPickerRow({
  space,
  expanded,
  onToggleExpand,
  sentIds,
  sendingId,
  onSendToChannel,
}: {
  space: Space;
  expanded: boolean;
  onToggleExpand: () => void;
  sentIds: ReadonlySet<string>;
  sendingId: string | null;
  onSendToChannel: (channel: SpaceChannel, spaceName: string) => void;
}) {
  const detailQuery = useQuery({
    queryKey: ['space', space.id],
    queryFn: () => spacesApi.getSpaceDetail(space.id),
    enabled: expanded,
  });

  const textChannels = React.useMemo(() => {
    const list = detailQuery.data?.channels || [];
    return [...list]
      .filter((c) => c.conversationId && (c.kind === 'text' || c.kind === 'announcement'))
      .sort((a, b) => a.position - b.position);
  }, [detailQuery.data]);

  return (
    <View className="border-b border-zinc-100 dark:border-zinc-900 py-2">
      <Pressable
        onPress={onToggleExpand}
        className="flex-row items-center justify-between py-1.5 gap-3"
      >
        <View className="flex-row items-center gap-3 flex-1 min-w-0">
          <SpaceIconBadge space={space} size="sm" />
          <View className="flex-1 min-w-0">
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
              {space.name}
            </Text>
            <Text className="text-[11px] text-zinc-500">
              {space.memberCount} {space.memberCount === 1 ? 'member' : 'members'}
            </Text>
          </View>
        </View>
        {expanded ? (
          <ChevronDown size={16} color="#71717a" />
        ) : (
          <ChevronRight size={16} color="#71717a" />
        )}
      </Pressable>

      {expanded ? (
        <View className="mt-1.5 ml-3 pl-3 border-l border-zinc-200 dark:border-zinc-800 gap-1.5">
          {detailQuery.isLoading ? (
            <ActivityIndicator size="small" className="my-2 self-start" />
          ) : textChannels.length === 0 ? (
            <Text className="text-xs text-zinc-500 py-1.5">No text channels available.</Text>
          ) : (
            textChannels.map((ch) => {
              const cid = ch.conversationId!;
              const isSent = sentIds.has(cid);
              const isSending = sendingId === cid;
              const Icon = ch.kind === 'announcement' ? Megaphone : Hash;
              return (
                <View
                  key={ch.id}
                  className="flex-row items-center justify-between py-1.5 gap-2"
                >
                  <View className="flex-row items-center gap-2 flex-1 min-w-0">
                    <Icon size={14} color="#71717a" />
                    <Text
                      className="text-xs font-medium text-zinc-800 dark:text-zinc-200"
                      numberOfLines={1}
                    >
                      {ch.name}
                    </Text>
                  </View>
                  <Pressable
                    disabled={isSent || isSending}
                    onPress={() => onSendToChannel(ch, space.name)}
                    className={`flex-row items-center gap-1 rounded-full px-3 py-1 ${
                      isSent
                        ? 'bg-emerald-500/15 border border-emerald-500/30'
                        : 'bg-zinc-900 dark:bg-zinc-100'
                    }`}
                  >
                    {isSending ? (
                      <ActivityIndicator size="small" color="#3b82f6" />
                    ) : isSent ? (
                      <>
                        <Check size={12} color="#10b981" />
                        <Text className="text-[11px] font-semibold text-emerald-500">Sent</Text>
                      </>
                    ) : (
                      <>
                        <Send size={11} color="#3b82f6" />
                        <Text className="text-[11px] font-semibold text-white dark:text-zinc-950">
                          Send
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}

function StudioPassFriendCard({
  conversation,
  searchQuery,
  selected,
  sent,
  onToggle,
}: {
  conversation: Conversation;
  searchQuery: string;
  selected: boolean;
  sent: boolean;
  onToggle: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const { title, avatarUrl } = useConversationDisplay(conversation);
  if (searchQuery && !title.toLowerCase().includes(searchQuery)) {
    return null;
  }

  const subtitle =
    conversation.kind === 'group' ? 'Group Chat' : `@${title.toLowerCase().replace(/\s+/g, '_')}`;

  return (
    <Pressable
      onPress={onToggle}
      style={
        selected
          ? { borderWidth: 1, borderColor: shared.storyUnviewed }
          : undefined
      }
      className={`w-[48.5%] rounded-lg p-3 justify-between gap-2.5 active:opacity-80 ${
        selected
          ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/40 dark:border-dark-outline-variant/40'
      }`}
    >
      <View className="flex-row items-start justify-between">
        <View className="relative">
          <View
            style={
              selected
                ? { borderWidth: 2, borderColor: shared.storyUnviewed, borderRadius: 9999, padding: 1 }
                : undefined
            }
          >
            <Avatar uri={avatarUrl} name={title} size="md" />
          </View>
          {selected ? (
            <View
              style={{ backgroundColor: shared.storyUnviewed }}
              className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-light-surface-container-high dark:border-dark-surface-container-high"
            />
          ) : null}
        </View>
        <View
          style={
            selected || sent
              ? { backgroundColor: shared.storyUnviewed }
              : undefined
          }
          className={`w-6 h-6 rounded-full items-center justify-center ${
            selected || sent
              ? ''
              : 'bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant'
          }`}
        >
          {selected || sent ? (
            <Check size={13} color={palette.onPrimary} />
          ) : null}
        </View>
      </View>

      <View>
        <Text
          className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface"
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          style={sent ? { color: shared.storyUnviewed } : undefined}
          className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
          numberOfLines={1}
        >
          {sent ? 'Pass sent' : subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function StudioPassSelectedAvatar({
  conversation,
  index,
}: {
  conversation: Conversation;
  index: number;
}) {
  const { title, avatarUrl } = useConversationDisplay(conversation);
  return (
    <View style={{ marginLeft: index === 0 ? 0 : -8 }}>
      <Avatar uri={avatarUrl} name={title} size="xs" />
    </View>
  );
}

export function ShareSheetModal({ target, onClose, onOpenQr }: ShareSheetModalProps) {
  const { palette, shared } = useAppTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const serverConfig = useServerStore((s) => s.config);

  const [destTab, setDestTab] = React.useState<ShareDestTab>('chats');
  const [search, setSearch] = React.useState('');
  const [note, setNote] = React.useState('');
  const [sentIds, setSentIds] = React.useState<Set<string>>(new Set());
  const [sendingId, setSendingId] = React.useState<string | null>(null);
  const [expandedSpaceId, setExpandedSpaceId] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [trackedUrl, setTrackedUrl] = React.useState<string | null>(null);

  const [passExpiry, setPassExpiry] = React.useState<'1d' | '7d' | 'never'>('7d');
  const [overrideInvite, setOverrideInvite] = React.useState<{ code: string; url?: string | null } | null>(null);
  const [updatingExpiry, setUpdatingExpiry] = React.useState(false);
  const [selectedConvIds, setSelectedConvIds] = React.useState<Set<string>>(() => new Set());
  const [sendingBatch, setSendingBatch] = React.useState(false);

  React.useEffect(() => {
    setDestTab('chats');
    setSearch('');
    setNote('');
    setSentIds(new Set());
    setSendingId(null);
    setExpandedSpaceId(null);
    setCopied(false);
    setTrackedUrl(null);
    setPassExpiry('7d');
    setOverrideInvite(null);
    setUpdatingExpiry(false);
    setSelectedConvIds(new Set());
    setSendingBatch(false);
  }, [target]);

  const effectiveTarget = React.useMemo<ShareTarget | null>(() => {
    if (!target) return null;
    if (target.kind === 'space_invite' && overrideInvite) {
      return {
        ...target,
        code: overrideInvite.code,
        url: overrideInvite.url ?? target.url,
      };
    }
    return target;
  }, [target, overrideInvite]);

  const fallbackUrl = React.useMemo(
    () => (effectiveTarget ? buildShareLink(effectiveTarget, serverConfig) : ''),
    [effectiveTarget, serverConfig]
  );
  const canonicalUrl = trackedUrl || fallbackUrl;

  const spaceDetailQuery = useQuery({
    queryKey: ['space', target?.kind === 'space_invite' ? target.spaceId : undefined],
    queryFn: () => spacesApi.getSpaceDetail((target as Extract<ShareTarget, { kind: 'space_invite' }>).spaceId!),
    enabled: Boolean(target?.kind === 'space_invite' && target.spaceId),
  });

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 40 }),
    enabled: Boolean(target),
  });

  const spacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
    enabled: Boolean(target && destTab === 'servers'),
  });

  const ensureTrackedUrl = async (): Promise<string> => {
    if (!target) return '';
    if (trackedUrl) return trackedUrl;
    try {
      if (target.kind === 'post') {
        const res = await socialApi.sharePost(target.id);
        const resolved = normalizeShareUrl(res?.url, fallbackUrl, serverConfig);
        setTrackedUrl(resolved);
        return resolved;
      }
      if (target.kind === 'reel') {
        const res = await reelsApi.shareReel(target.id);
        const resolved = normalizeShareUrl(res?.url, fallbackUrl, serverConfig);
        setTrackedUrl(resolved);
        return resolved;
      }
      if (target.kind === 'comment') {
        const res = await socialApi.shareComment(target.commentId);
        const resolved = normalizeShareUrl(res?.url, fallbackUrl, serverConfig);
        setTrackedUrl(resolved);
        return resolved;
      }
    } catch {
      // Fallback cleanly to client canonical URL
    }
    return fallbackUrl;
  };

  const handleSendToConversation = async (conversationId: string, label: string) => {
    if (!target || sendingId) return;
    setSendingId(conversationId);
    try {
      const url = await ensureTrackedUrl();
      const body = buildInAppChatMessage(target, url, note);
      await chatApi.sendMessageHttp(conversationId, body);
      setSentIds((prev) => new Set(prev).add(conversationId));
      void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast(`Sent to ${label}`, undefined, 'success');
    } catch (err) {
      showToast(
        'Send failed',
        err instanceof Error ? err.message : 'Could not send message.',
        'error'
      );
    } finally {
      setSendingId(null);
    }
  };

  const handleCopyLink = async () => {
    if (!effectiveTarget) return;
    const url = await ensureTrackedUrl();
    const copyValue = effectiveTarget.kind === 'message' ? effectiveTarget.body : url;
    await Clipboard.setStringAsync(copyValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast(
      effectiveTarget.kind === 'message' ? 'Message copied' : 'Link copied',
      copyValue,
      'success'
    );
  };

  const handleExternalShare = async () => {
    if (!effectiveTarget) return;
    try {
      const url = await ensureTrackedUrl();
      const payload = buildExternalSharePayload(effectiveTarget, url);
      await Share.share(payload);
    } catch {
      // Dismissed share sheet
    }
  };

  const handleChangePassExpiry = async (next: '1d' | '7d' | 'never') => {
    setPassExpiry(next);
    if (target?.kind !== 'space_invite' || !target.spaceId || updatingExpiry) return;
    setUpdatingExpiry(true);
    try {
      const expiresInHours = next === '1d' ? 24 : next === '7d' ? 168 : null;
      const invite = await spacesApi.createInvite(target.spaceId, { expiresInHours });
      setOverrideInvite({ code: invite.code, url: invite.url });
      setTrackedUrl(null);
      void queryClient.invalidateQueries({ queryKey: ['space-invites', target.spaceId] });
    } catch {
      // Keep current invite if regeneration fails
    } finally {
      setUpdatingExpiry(false);
    }
  };

  const toggleFriendSelect = (convId: string) => {
    setSelectedConvIds((prev) => {
      const next = new Set(prev);
      if (next.has(convId)) next.delete(convId);
      else next.add(convId);
      return next;
    });
  };

  const handleSendSelectedPasses = async () => {
    if (!effectiveTarget) return;
    const ids = Array.from(selectedConvIds);
    if (ids.length === 0) {
      onClose();
      return;
    }
    setSendingBatch(true);
    try {
      const url = await ensureTrackedUrl();
      const body = buildInAppChatMessage(effectiveTarget, url, note);
      let sentCount = 0;
      for (const convId of ids) {
        await chatApi.sendMessageHttp(convId, body);
        setSentIds((prev) => new Set(prev).add(convId));
        void queryClient.invalidateQueries({ queryKey: ['messages', convId] });
        sentCount += 1;
      }
      void queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setSelectedConvIds(new Set());
      showToast(
        `Sent ${sentCount} ${sentCount === 1 ? 'Pass' : 'Passes'}`,
        undefined,
        'success'
      );
    } catch (err) {
      showToast(
        'Send failed',
        err instanceof Error ? err.message : 'Could not send pass.',
        'error'
      );
    } finally {
      setSendingBatch(false);
    }
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredSpaces = React.useMemo(() => {
    const list = spacesQuery.data || [];
    if (!normalizedSearch) return list;
    return list.filter((s) => s.name.toLowerCase().includes(normalizedSearch));
  }, [spacesQuery.data, normalizedSearch]);

  const titleLabel = (() => {
    if (!target) return 'Share';
    switch (target.kind) {
      case 'space_invite':
        return 'Share Server';
      case 'group_invite':
        return 'Share Group';
      case 'reel':
        return 'Share Reel';
      case 'post':
        return 'Share Post';
      case 'profile':
        return 'Share Profile';
      case 'story':
        return 'Share Story';
      case 'comment':
        return 'Share Comment';
      case 'live':
        return 'Share Live Stream';
      case 'message':
        return 'Share Message';
    }
  })();

  if (effectiveTarget?.kind === 'space_invite') {
    const spaceDetail = spaceDetailQuery.data?.space;
    const allConversations = conversationsQuery.data || [];
    const selectedConversations = allConversations.filter((c) => selectedConvIds.has(c.id));
    const expiryLabel =
      passExpiry === '1d'
        ? 'Valid 1 day · ∞ uses'
        : passExpiry === '7d'
          ? 'Valid 7 days · ∞ uses'
          : 'Never expires · ∞ uses';

    return (
      <Modal
        visible={Boolean(target)}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={onClose}
      >
        <SafeAreaProvider style={{ flex: 1 }}>
          <Screen
            edges={['top', 'bottom', 'left', 'right']}
            className="bg-light-surface dark:bg-dark-surface"
          >
            {/* 1. MINIMAL HEADER */}
            <View className="px-4 py-3 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                <View
                  style={{ backgroundColor: shared.storyUnviewed }}
                  className="w-2.5 h-2.5 rounded-full"
                />
                <Text
                  className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                  numberOfLines={1}
                >
                  Invite to Space
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/50 items-center justify-center"
                accessibilityLabel="Close invite"
              >
                <X size={18} color={palette.onSurface} />
              </Pressable>
            </View>

            <ScrollView
              className="flex-1"
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100, gap: 16 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* 2. PERFORATED VIP BACKSTAGE PASS TICKET */}
              <View className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/50 dark:border-dark-outline-variant/50 overflow-hidden">
                {/* Top Atmospheric Banner */}
                <View className="h-28 relative overflow-hidden bg-light-surface-container dark:bg-dark-surface-container">
                  {spaceDetail?.bannerUrl || spaceDetail?.iconUrl ? (
                    <Image
                      source={{ uri: (spaceDetail.bannerUrl || spaceDetail.iconUrl)! }}
                      className="w-full h-full opacity-45"
                      resizeMode="cover"
                    />
                  ) : null}
                  <View className="absolute inset-0 bg-black/35 px-4 pb-3 flex-row items-end justify-between gap-2">
                    <View className="flex-1 min-w-0">
                      <Text
                        style={{ color: shared.storyUnviewed }}
                        className="text-[11px] font-mono uppercase tracking-widest"
                      >
                        VIP SPACE PASS
                      </Text>
                      <Text
                        className="text-lg font-bold text-white mt-0.5"
                        numberOfLines={1}
                      >
                        {effectiveTarget.spaceName}
                      </Text>
                    </View>
                    {spaceDetail?.memberCount ? (
                      <View className="px-2.5 py-1 rounded-full bg-black/65">
                        <Text className="text-xs font-mono text-white">
                          {spaceDetail.memberCount.toLocaleString()}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Perforated Ticket Tear Line */}
                <View className="flex-row items-center justify-between py-2">
                  <View className="w-5 h-5 rounded-full bg-light-surface dark:bg-dark-surface -ml-2.5 border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50" />
                  <View className="flex-1 border-t border-dashed border-light-outline-variant dark:border-dark-outline-variant mx-2" />
                  <View className="w-5 h-5 rounded-full bg-light-surface dark:bg-dark-surface -mr-2.5 border-l border-light-outline-variant/50 dark:border-dark-outline-variant/50" />
                </View>

                {/* Bottom Pass Code + QR + Validity */}
                <View className="px-4 pb-4 pt-1 gap-3">
                  <View className="flex-row items-center gap-3">
                    <Pressable
                      onPress={() => {
                        if (onOpenQr) {
                          onClose();
                          onOpenQr();
                        } else {
                          void handleExternalShare();
                        }
                      }}
                      className="w-16 h-16 rounded-md bg-light-primary dark:bg-dark-primary items-center justify-center"
                      accessibilityLabel="Open QR pass"
                    >
                      <QrCode size={36} color={palette.onPrimary} />
                    </Pressable>

                    <View className="flex-1 min-w-0 gap-1">
                      <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Access Code
                      </Text>
                      <View className="flex-row items-center justify-between gap-2">
                        <Text
                          className="text-base font-mono font-bold text-light-on-surface dark:text-dark-on-surface tracking-wider flex-1"
                          numberOfLines={1}
                        >
                          {effectiveTarget.code}
                        </Text>
                        <Pressable
                          onPress={() => void handleCopyLink()}
                          style={{ backgroundColor: shared.storyUnviewed }}
                          className="px-3 py-1.5 rounded-full flex-row items-center gap-1"
                        >
                          {copied ? (
                            <Check size={12} color={palette.onPrimary} />
                          ) : (
                            <Copy size={12} color={palette.onPrimary} />
                          )}
                          <Text
                            style={{ color: palette.onPrimary }}
                            className="text-xs font-semibold"
                          >
                            {copied ? 'Copied' : 'Copy'}
                          </Text>
                        </Pressable>
                      </View>
                      <Text
                        className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        numberOfLines={1}
                      >
                        {canonicalUrl}
                      </Text>
                    </View>
                  </View>

                  {/* Pass Validity Stamp */}
                  <View className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 py-2 flex-row items-center justify-between gap-2">
                    <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {updatingExpiry ? 'Updating pass...' : expiryLabel}
                    </Text>
                    <View className="flex-row items-center gap-1">
                      {(
                        [
                          { key: '1d', label: '1d' },
                          { key: '7d', label: '7d' },
                          { key: 'never', label: '∞' },
                        ] as const
                      ).map((opt) => {
                        const active = passExpiry === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            onPress={() => void handleChangePassExpiry(opt.key)}
                            className={`px-2 py-0.5 rounded-full ${
                              active
                                ? 'bg-light-surface-container-highest dark:bg-dark-surface-container-highest'
                                : ''
                            }`}
                          >
                            <Text
                              className={`text-[11px] font-mono ${
                                active
                                  ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>

              {/* 3. TAP-TO-INVITE 2-COLUMN BENTO FRIEND GRID */}
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tap Friends to Hand Pass
                  </Text>
                  <Text
                    style={{ color: shared.storyUnviewed }}
                    className="text-xs font-mono font-medium"
                  >
                    {selectedConvIds.size} selected
                  </Text>
                </View>

                <View className="rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/40 dark:border-dark-outline-variant/40 px-3.5 py-2 flex-row items-center gap-2">
                  <Search size={15} color={palette.onSurfaceVariant} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Filter friends..."
                    placeholderTextColor={palette.onSurfaceVariant}
                    className="flex-1 text-xs text-light-on-surface dark:text-dark-on-surface py-0"
                  />
                  {search ? (
                    <Pressable onPress={() => setSearch('')}>
                      <X size={14} color={palette.onSurfaceVariant} />
                    </Pressable>
                  ) : null}
                </View>

                {conversationsQuery.isLoading ? (
                  <ActivityIndicator className="my-8" color={palette.primary} />
                ) : allConversations.length === 0 ? (
                  <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center">
                    <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No chats or friends yet. Copy or share the pass link above.
                    </Text>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap justify-between gap-y-2">
                    {allConversations.map((conv) => (
                      <StudioPassFriendCard
                        key={conv.id}
                        conversation={conv}
                        searchQuery={normalizedSearch}
                        selected={selectedConvIds.has(conv.id)}
                        sent={sentIds.has(conv.id)}
                        onToggle={() => toggleFriendSelect(conv.id)}
                      />
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>

            {/* 4. FLOATING SPLIT SEND-PASS DOCK */}
            <View className="absolute bottom-4 left-4 right-4 bg-light-surface-container/95 dark:bg-dark-surface-container/95 border border-light-outline-variant/50 dark:border-dark-outline-variant/50 rounded-full p-1.5 pl-3 flex-row items-center justify-between gap-2 shadow-xl">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                {selectedConversations.length > 0 ? (
                  <View className="flex-row items-center">
                    {selectedConversations.slice(0, 3).map((c, idx) => (
                      <StudioPassSelectedAvatar key={c.id} conversation={c} index={idx} />
                    ))}
                  </View>
                ) : (
                  <Pressable
                    onPress={() => void handleExternalShare()}
                    className="w-7 h-7 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center"
                    accessibilityLabel="External share"
                  >
                    <Share2 size={14} color={palette.onSurface} />
                  </Pressable>
                )}
                <Text
                  className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
                  numberOfLines={1}
                >
                  {selectedConvIds.size > 0
                    ? `${selectedConvIds.size} ${selectedConvIds.size === 1 ? 'pass' : 'passes'} ready`
                    : 'Share pass externally'}
                </Text>
              </View>

              <Pressable
                disabled={sendingBatch}
                onPress={() => void handleSendSelectedPasses()}
                style={{ backgroundColor: shared.storyUnviewed }}
                className="px-4 py-2 rounded-full flex-row items-center gap-1"
              >
                <Text
                  style={{ color: palette.onPrimary }}
                  className="text-xs font-semibold"
                >
                  {sendingBatch
                    ? 'Sending...'
                    : selectedConvIds.size > 0
                      ? `Send ${selectedConvIds.size} ${selectedConvIds.size === 1 ? 'Pass' : 'Passes'}`
                      : 'Done'}
                </Text>
                {selectedConvIds.size > 0 && !sendingBatch ? (
                  <ArrowRight size={13} color={palette.onPrimary} />
                ) : null}
              </Pressable>
            </View>
          </Screen>
        </SafeAreaProvider>
      </Modal>
    );
  }

  return (
    <Modal visible={Boolean(target)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/65">
        <Pressable className="flex-1" onPress={onClose} />
        <View className="max-h-[85%] rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-5 pt-3 pb-7">
          <View className="self-center w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mb-3" />

          {/* Header */}
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {titleLabel}
            </Text>
            <Pressable onPress={onClose} className="p-1.5 rounded-full">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          {target ? (
            <>
              <TargetPreviewHeader target={target} canonicalUrl={canonicalUrl} />

              {/* Optional note + Search */}
              <View className="mt-3 gap-2">
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Add a note (optional)..."
                  placeholderTextColor="#71717a"
                  maxLength={240}
                  className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-xs text-zinc-900 dark:text-zinc-100"
                />

                <View className="flex-row items-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
                  <Search size={15} color="#71717a" />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder={
                      destTab === 'chats' ? 'Search chats & groups...' : 'Search servers...'
                    }
                    placeholderTextColor="#71717a"
                    className="flex-1 text-xs text-zinc-900 dark:text-zinc-100 py-0.5"
                  />
                  {search ? (
                    <Pressable onPress={() => setSearch('')}>
                      <X size={14} color="#71717a" />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* In-App Destination Tabs: Chats vs Servers */}
              <View className="mt-3 flex-row rounded-xl bg-zinc-100 dark:bg-zinc-900 p-1">
                {(
                  [
                    { key: 'chats', label: 'Send to Chats' },
                    { key: 'servers', label: 'Send to Servers' },
                  ] as const
                ).map((t) => {
                  const active = destTab === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      onPress={() => setDestTab(t.key)}
                      className={`flex-1 rounded-lg py-2 items-center ${
                        active ? 'bg-white dark:bg-zinc-800' : ''
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500'
                        }`}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* In-app Recipient List */}
              <View className="h-56 mt-2">
                {destTab === 'chats' ? (
                  conversationsQuery.isLoading ? (
                    <ActivityIndicator className="my-10" />
                  ) : (
                    <FlatList
                      data={conversationsQuery.data || []}
                      keyExtractor={(c) => c.id}
                      keyboardShouldPersistTaps="handled"
                      renderItem={({ item }) => (
                        <ShareChatRow
                          conversation={item}
                          searchQuery={normalizedSearch}
                          sent={sentIds.has(item.id)}
                          sending={sendingId === item.id}
                          onSend={(label) => void handleSendToConversation(item.id, label)}
                        />
                      )}
                      ListEmptyComponent={
                        <Text className="py-10 text-center text-xs text-zinc-500">
                          No chats or groups yet.
                        </Text>
                      }
                    />
                  )
                ) : spacesQuery.isLoading ? (
                  <ActivityIndicator className="my-10" />
                ) : (
                  <FlatList
                    data={filteredSpaces}
                    keyExtractor={(s) => s.id}
                    keyboardShouldPersistTaps="handled"
                    renderItem={({ item }) => (
                      <ServerChannelPickerRow
                        space={item}
                        expanded={expandedSpaceId === item.id}
                        onToggleExpand={() =>
                          setExpandedSpaceId((curr) => (curr === item.id ? null : item.id))
                        }
                        sentIds={sentIds}
                        sendingId={sendingId}
                        onSendToChannel={(ch, spaceName) => {
                          if (!ch.conversationId) return;
                          void handleSendToConversation(
                            ch.conversationId,
                            `${spaceName} #${ch.name}`
                          );
                        }}
                      />
                    )}
                    ListEmptyComponent={
                      <Text className="py-10 text-center text-xs text-zinc-500">
                        No Servers joined yet.
                      </Text>
                    }
                  />
                )}
              </View>

              {/* Bottom Actions Inside Own Popup: Copy Link + External Apps (+ QR when available) */}
              <View className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 flex-row gap-2">
                <Pressable
                  onPress={() => void handleCopyLink()}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 py-3"
                >
                  {copied ? <Check size={15} color="#10b981" /> : <Copy size={15} color="#71717a" />}
                  <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {copied
                      ? 'Copied'
                      : target.kind === 'message'
                        ? 'Copy Text'
                        : 'Copy Link'}
                  </Text>
                </Pressable>

                {onOpenQr ? (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenQr();
                    }}
                    className="flex-row items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-3"
                  >
                    <QrCode size={15} color="#71717a" />
                    <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      QR
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={() => void handleExternalShare()}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 py-3"
                >
                  <Share2 size={15} color="#3b82f6" />
                  <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                    External Share
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </KeyboardShiftView>
    </Modal>
  );
}
