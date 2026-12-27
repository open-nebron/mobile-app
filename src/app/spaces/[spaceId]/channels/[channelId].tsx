import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  BellOff,
  Bot,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  FolderPlus,
  Hash,
  HeadphoneOff,
  Heart,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquareText,
  Mic,
  MicOff,
  MoreHorizontal,
  Navigation,
  Paperclip,
  Pencil,
  PhoneOff,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  Share2,
  SmilePlus,
  Sticker,
  Trash2,
  User,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { SlideDrawer } from '@/components/ui/SlideDrawer';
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
import { ForwardMessageModal } from '@/components/chat/ForwardMessageModal';
import { EmojiPickerModal } from '@/components/chat/EmojiPickerModal';
import { LocationShareModal } from '@/components/chat/LocationShareModal';
import { uploadMobileChatMedia } from '@/lib/chat-media';
import { normalizeMediaUrl } from '@/lib/server-config';
import { useServerStore } from '@/stores/server-store';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import {
  getBotPresences,
  listChannelCommands,
  listSpaceBots,
  sendBotInteraction,
  type BotCommandItem,
  type BotPresenceEntry,
} from '@/lib/bot-interactions-api';
import { SpaceAdminModal } from '@/components/spaces/SpaceAdminModal';
import type { ShareTarget } from '@/lib/share-utils';
import { SpaceIconBadge } from '@/components/spaces/SpaceIconBadge';
import { ChannelIcon, ChannelIconPicker } from '@/components/spaces/ChannelIcon';
import { ThreadChatModal } from '@/components/spaces/ThreadChatModal';
import { chatApi } from '@/lib/chat-api';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  PERMISSION_GROUPS,
  canBanMembers,
  canCreateInvites,
  canKickMembers,
  canManageChannels,
  canManageMessages,
  canManageSpace,
  getOverrideState,
  parsePermissions,
  setOverrideBit,
  type ChannelPermissionOverride,
} from '@/lib/permissions';
import { groupChannelsByCategory, spacesApi } from '@/lib/spaces-api';
import { useAppTheme } from '@/lib/theme';
import { formatMessagePreview, parseStickerMessageBody } from '@/lib/chat-markdown';
import { useProfile } from '@/hooks/useProfile';
import { getWsClient } from '@/hooks/useWs';
import { useCallStore } from '@/stores/call-store';
import { useChatPrefsStore } from '@/stores/chat-store';
import type {
  ChatMessage,
  MuteDuration,
  SpaceChannel,
  SpaceChannelKind,
  SpaceMember,
  SpaceThread,
} from '@/types';
import type { StickerItem, StickerMessagePayload } from '@/types/chat';

function isGroupedMessage(curr: ChatMessage, prev?: ChatMessage): boolean {
  if (!prev) return false;
  if (curr.ephemeral || prev.ephemeral) return false;
  if (curr.kind === 'system' || prev.kind === 'system') return false;
  if (curr.kind?.startsWith('system') || prev.kind?.startsWith('system')) return false;
  if (curr.senderId !== prev.senderId) return false;
  const diff = new Date(curr.createdAt).getTime() - new Date(prev.createdAt).getTime();
  return diff >= 0 && diff < 5 * 60 * 1000;
}

function VoiceChannelMiniList({
  spaceId,
  channelId,
  memberById,
  currentUserId,
  currentUserName,
  currentUserAvatar,
}: {
  spaceId: string;
  channelId: string;
  memberById: Map<string, SpaceMember>;
  currentUserId?: string;
  currentUserName?: string | null;
  currentUserAvatar?: string | null;
}) {
  const isConnectedHere = useCallStore(
    (s) => s.activeVoice?.channelId === channelId
  );
  const voiceMicMuted = useCallStore((s) => s.voiceMicMuted);
  const voiceDeafened = useCallStore((s) => s.voiceDeafened);
  const voiceScreenSharing = useCallStore((s) => s.voiceScreenSharing);
  const voiceConnectionState = useCallStore((s) => s.voiceConnectionState);

  const voiceQuery = useQuery({
    queryKey: ['space-voice-state', spaceId, channelId],
    queryFn: () => spacesApi.getVoiceState(spaceId, channelId),
    enabled: Boolean(spaceId && channelId),
    refetchInterval: 8_000,
    staleTime: 4_000,
  });

  const participants = React.useMemo(() => {
    const map = new Map<
      string,
      {
        userId: string;
        name: string;
        avatarUrl?: string | null;
        muted?: boolean;
        deafened?: boolean;
      }
    >();

    for (const p of voiceQuery.data?.participants || []) {
      const m = memberById.get(p.userId);
      const isSelfHere = isConnectedHere && p.userId === currentUserId;
      map.set(p.userId, {
        userId: p.userId,
        name: p.name || m?.nickname || m?.name || p.username || m?.username || 'Member',
        avatarUrl: p.avatarUrl ?? m?.avatarUrl,
        muted: isSelfHere ? voiceMicMuted || Boolean(p.serverMuted) : Boolean(p.muted || p.serverMuted),
        deafened: isSelfHere ? voiceDeafened || Boolean(p.serverDeafened) : Boolean(p.deafened || p.serverDeafened),
      });
    }

    if (isConnectedHere && currentUserId && !map.has(currentUserId)) {
      const m = memberById.get(currentUserId);
      map.set(currentUserId, {
        userId: currentUserId,
        name: m?.nickname || m?.name || currentUserName || 'You',
        avatarUrl: m?.avatarUrl ?? currentUserAvatar,
        muted: voiceMicMuted,
        deafened: voiceDeafened,
      });
    }

    return Array.from(map.values());
  }, [voiceQuery.data, memberById, isConnectedHere, currentUserId, currentUserName, currentUserAvatar, voiceMicMuted, voiceDeafened]);

  if (participants.length === 0) return null;

  return (
    <View className="pl-7 pr-3 pb-1.5 gap-1">
      {participants.map((p) => (
        <View key={p.userId} className="flex-row items-center gap-2 py-0.5">
          <Avatar uri={p.avatarUrl} name={p.name} size="xs" />
          <Text className="text-xs text-zinc-300 flex-1" numberOfLines={1}>
            {p.name}
          </Text>
          {p.deafened ? <HeadphoneOff size={11} color="#ef4444" /> : null}
          {p.muted ? <MicOff size={11} color="#ef4444" /> : null}
        </View>
      ))}
    </View>
  );
}

function VoiceHubRoomCard({
  spaceId,
  channel,
  memberById,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  isConnectedHere,
  compact = false,
  onJoin,
  onLongPress,
}: {
  spaceId: string;
  channel: SpaceChannel;
  memberById: Map<string, SpaceMember>;
  currentUserId?: string;
  currentUserName?: string | null;
  currentUserAvatar?: string | null;
  isConnectedHere: boolean;
  compact?: boolean;
  onJoin: () => void;
  onLongPress?: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const voiceQuery = useQuery({
    queryKey: ['space-voice-state', spaceId, channel.id],
    queryFn: () => spacesApi.getVoiceState(spaceId, channel.id),
    enabled: Boolean(spaceId && channel.id),
    refetchInterval: 8_000,
    staleTime: 4_000,
  });

  const participants = React.useMemo(() => {
    const map = new Map<string, { userId: string; name: string; avatarUrl?: string | null }>();
    for (const p of voiceQuery.data?.participants || []) {
      const m = memberById.get(p.userId);
      map.set(p.userId, {
        userId: p.userId,
        name: p.name || m?.nickname || m?.name || p.username || m?.username || 'Member',
        avatarUrl: p.avatarUrl ?? m?.avatarUrl,
      });
    }
    if (isConnectedHere && currentUserId && !map.has(currentUserId)) {
      const m = memberById.get(currentUserId);
      map.set(currentUserId, {
        userId: currentUserId,
        name: m?.nickname || m?.name || currentUserName || 'You',
        avatarUrl: m?.avatarUrl ?? currentUserAvatar,
      });
    }
    return Array.from(map.values());
  }, [voiceQuery.data, memberById, isConnectedHere, currentUserId, currentUserName, currentUserAvatar]);

  const isLive = participants.length > 0 || isConnectedHere;

  if (compact) {
    return (
      <Pressable
        onPress={onJoin}
        onLongPress={onLongPress}
        style={
          isLive
            ? { borderWidth: 1, borderColor: `${shared.storyUnviewed}66` }
            : undefined
        }
        className="w-52 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 justify-between gap-2.5 active:opacity-80"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface flex-1"
            numberOfLines={1}
          >
            {channel.name}
          </Text>
          <Text
            style={{ color: isLive ? shared.storyUnviewed : palette.onSurfaceVariant }}
            className="text-[11px] font-mono font-medium"
          >
            {isLive ? `${participants.length} live` : 'Open'}
          </Text>
        </View>
        <View className="flex-row items-center justify-between gap-2">
          {participants.length > 0 ? (
            <View className="flex-row items-center">
              {participants.slice(0, 3).map((p, idx) => (
                <View key={p.userId} style={{ marginLeft: idx === 0 ? 0 : -6 }}>
                  <Avatar uri={p.avatarUrl} name={p.name} size="xs" />
                </View>
              ))}
            </View>
          ) : (
            <Text
              className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
              numberOfLines={1}
            >
              Tap to start
            </Text>
          )}
          <View
            className={`px-3 py-1 rounded-full ${
              isConnectedHere
                ? 'bg-emerald-500/20'
                : 'bg-light-primary dark:bg-dark-primary'
            }`}
          >
            <Text
              style={isConnectedHere ? { color: shared.storyUnviewed } : undefined}
              className={`text-[11px] font-semibold ${
                isConnectedHere
                  ? ''
                  : 'text-light-on-primary dark:text-dark-on-primary'
              }`}
            >
              {isConnectedHere ? 'Joined' : 'Join'}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onJoin}
      onLongPress={onLongPress}
      style={
        isLive
          ? { borderWidth: 1, borderColor: `${shared.storyUnviewed}66` }
          : undefined
      }
      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2.5 active:opacity-80"
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0">
          <Volume2
            size={16}
            color={isLive ? shared.storyUnviewed : palette.onSurfaceVariant}
          />
          <Text
            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface flex-1"
            numberOfLines={1}
          >
            {channel.name}
          </Text>
        </View>
        <Text
          style={{ color: isLive ? shared.storyUnviewed : palette.onSurfaceVariant }}
          className="text-xs font-mono font-medium"
        >
          {isLive ? `${participants.length} live` : 'Idle'}
        </Text>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        {participants.length > 0 ? (
          <View className="flex-row items-center gap-2 flex-1 min-w-0">
            <View className="flex-row items-center">
              {participants.slice(0, 4).map((p, idx) => (
                <View key={p.userId} style={{ marginLeft: idx === 0 ? 0 : -6 }}>
                  <Avatar uri={p.avatarUrl} name={p.name} size="xs" />
                </View>
              ))}
            </View>
            <Text
              className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
              numberOfLines={1}
            >
              {participants.map((p) => p.name.split(' ')[0]).join(', ')}
            </Text>
          </View>
        ) : (
          <Text
            className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex-1"
            numberOfLines={1}
          >
            {channel.topic || 'Tap to join voice'}
          </Text>
        )}
        <View
          className={`px-3.5 py-1.5 rounded-full ${
            isConnectedHere
              ? 'bg-emerald-500/20'
              : 'bg-light-primary dark:bg-dark-primary'
          }`}
        >
          <Text
            style={isConnectedHere ? { color: shared.storyUnviewed } : undefined}
            className={`text-xs font-semibold ${
              isConnectedHere
                ? ''
                : 'text-light-on-primary dark:text-dark-on-primary'
            }`}
          >
            {isConnectedHere ? 'Connected' : 'Join'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function SpaceChannelScreen() {
  const { spaceId, channelId } = useLocalSearchParams<{ spaceId: string; channelId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();
  const { palette, shared } = useAppTheme();
  const activeVoice = useCallStore((s) => s.activeVoice);
  const activeVoiceChannelId = activeVoice?.channelId;
  const voiceMicMuted = useCallStore((s) => s.voiceMicMuted);
  const voiceDeafened = useCallStore((s) => s.voiceDeafened);
  const voiceScreenSharing = useCallStore((s) => s.voiceScreenSharing);
  const voiceConnectionState = useCallStore((s) => s.voiceConnectionState);
  const serverConfig = useServerStore((s) => s.config);

  React.useEffect(() => {
    if (!spaceId) return;
    void queryClient.invalidateQueries({ queryKey: ['space-voice-state', spaceId] });
  }, [spaceId, activeVoiceChannelId, queryClient]);

  const [body, setBody] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessage | null>(null);
function safeRoleColor(color?: string | null, fallback?: string): string | undefined {
  if (!color) return fallback;
  const hex = color.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Prevent dark/black role colors from becoming invisible on dark backgrounds.
  return luminance < 0.22 ? fallback : color;
}

  const [attachSheetOpen, setAttachSheetOpen] = React.useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<{
    label: string;
    sent: number;
    total: number;
    percent: number;
  } | null>(null);
  const [stickerOpen, setStickerOpen] = React.useState(false);
  const [pendingSticker, setPendingSticker] = React.useState<StickerItem | null>(null);
  const [sendingSticker, setSendingSticker] = React.useState(false);
  const [stickerHold, setStickerHold] = React.useState<{
    sticker: StickerMessagePayload;
    message: ChatMessage;
  } | null>(null);
  const [forwardMsg, setForwardMsg] = React.useState<ChatMessage | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = React.useState(false);
  const [locationModalOpen, setLocationModalOpen] = React.useState(false);
  const [locationMode, setLocationMode] = React.useState<'static' | 'live'>('static');

  const [showChannelsDrawer, setShowChannelsDrawer] = React.useState(false);
  const [showMembersDrawer, setShowMembersDrawer] = React.useState(false);
  const [memberFilter, setMemberFilter] = React.useState<'all' | 'online' | 'bot' | 'offline'>('all');
  const [offlineCollapsed, setOfflineCollapsed] = React.useState(false);
  const [hubTab, setHubTab] = React.useState<'rooms' | 'voice'>('rooms');
  const [hubSearch, setHubSearch] = React.useState('');
  const [collapsedCategoryIds, setCollapsedCategoryIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const toggleCategoryCollapsed = React.useCallback((catId: string) => {
    setCollapsedCategoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  }, []);
  const messagesListRef = React.useRef<FlatList<ChatMessage>>(null);
  const drawerSwipeGesture = React.useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-24, 24])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          if (e.translationX > 55 || (e.velocityX > 480 && e.translationX > 20)) {
            void Haptics.selectionAsync().catch(() => {});
            setShowChannelsDrawer(true);
          } else if (e.translationX < -55 || (e.velocityX < -480 && e.translationX < -20)) {
            void Haptics.selectionAsync().catch(() => {});
            setShowMembersDrawer(true);
          }
        }),
    [],
  );
  const [showPinnedModal, setShowPinnedModal] = React.useState(false);
  const [showThreadsModal, setShowThreadsModal] = React.useState(false);
  const [showEncryptionInfo, setShowEncryptionInfo] = React.useState(false);
  const [showAdminModal, setShowAdminModal] = React.useState(false);
  const [activeThread, setActiveThread] = React.useState<SpaceThread | null>(null);
  const [activeActionMsg, setActiveActionMsg] = React.useState<ChatMessage | null>(null);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = React.useState(false);
  const [showMuteSheet, setShowMuteSheet] = React.useState(false);

  // Create Channel / Category / Nickname / Forum modals
  const [showCreateChannel, setShowCreateChannel] = React.useState(false);
  const [newChName, setNewChName] = React.useState('');
  const [newChKind, setNewChKind] = React.useState<SpaceChannelKind>('text');
  const [newChTopic, setNewChTopic] = React.useState('');
  const [newChIcon, setNewChIcon] = React.useState<string | null>(null);
  const [newChIconColor, setNewChIconColor] = React.useState<string | null>(null);

  const [showCreateCategory, setShowCreateCategory] = React.useState(false);
  const [newCatName, setNewCatName] = React.useState('');

  const [showNicknameModal, setShowNicknameModal] = React.useState(false);
  const [nicknameInput, setNicknameInput] = React.useState('');

  const [showNewForumPost, setShowNewForumPost] = React.useState(false);
  const [editingChannel, setEditingChannel] = React.useState<SpaceChannel | null>(null);
  const [editChName, setEditChName] = React.useState('');
  const [editChTopic, setEditChTopic] = React.useState('');
  const [editChCategoryId, setEditChCategoryId] = React.useState<string | null>(null);
  const [editChSlowMode, setEditChSlowMode] = React.useState<number>(0);
  const [editChIcon, setEditChIcon] = React.useState<string | null>(null);
  const [editChIconColor, setEditChIconColor] = React.useState<string | null>(null);
  const [editChOverrides, setEditChOverrides] = React.useState<ChannelPermissionOverride[]>([]);
  const [editChRoleId, setEditChRoleId] = React.useState<string>('');
  const [editingCategory, setEditingCategory] = React.useState<{ id: string; name: string } | null>(null);
  const [editCatName, setEditCatName] = React.useState('');
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);

  const openEditChannelModal = (ch: SpaceChannel) => {
    setEditingChannel(ch);
    setEditChName(ch.name);
    setEditChTopic(ch.topic || '');
    setEditChCategoryId(ch.categoryId ?? null);
    setEditChSlowMode(ch.slowModeSeconds || 0);
    setEditChIcon(ch.icon ?? null);
    setEditChIconColor(ch.iconColor ?? null);
    setEditChOverrides((ch.permissionOverrides || []) as ChannelPermissionOverride[]);
    const roles = detailQuery.data?.roles || [];
    const defaultRole = roles.find((r) => r.isDefault) || roles[0];
    setEditChRoleId(defaultRole?.id || '');
  };
  const [forumTitle, setForumTitle] = React.useState('');
  const [forumBody, setForumBody] = React.useState('');
  const [forumTagsRaw, setForumTagsRaw] = React.useState('');
  const [selectedForumTag, setSelectedForumTag] = React.useState<string | undefined>(undefined);

  const [memberSearch, setMemberSearch] = React.useState('');
  const [modMember, setModMember] = React.useState<SpaceMember | null>(null);
  const [appsTarget, setAppsTarget] = React.useState<{
    commands: BotCommandItem[];
    messageId?: string;
    userId?: string;
    title: string;
  } | null>(null);
  const [manualRefreshing, setManualRefreshing] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['space', spaceId],
    queryFn: () => spacesApi.getSpaceDetail(spaceId!),
    enabled: Boolean(spaceId),
  });

  const spaceBotsQuery = useQuery({
    queryKey: ['space-bots', spaceId],
    queryFn: () => listSpaceBots(spaceId!),
    enabled: Boolean(spaceId),
    staleTime: 30_000,
  });
  const installedBots = React.useMemo(() => spaceBotsQuery.data ?? [], [spaceBotsQuery.data]);
  const installedBotIds = React.useMemo(
    () => installedBots.map((b) => b.botId).filter(Boolean),
    [installedBots]
  );
  const botPresencesQuery = useQuery<Record<string, BotPresenceEntry>>({
    queryKey: ['bot-presences', installedBotIds.join(',')],
    queryFn: () => getBotPresences(installedBotIds),
    enabled: installedBotIds.length > 0,
    refetchInterval: 15_000,
  });

  const mySpacesQuery = useQuery({
    queryKey: ['spaces', 'mine'],
    queryFn: () => spacesApi.getMySpaces(),
    enabled: showChannelsDrawer,
  });

  const membersQuery = useQuery({
    queryKey: ['space-members', spaceId],
    queryFn: () => spacesApi.listMembers(spaceId!, { limit: 100 }),
    enabled: Boolean(spaceId),
  });

  const unreadQuery = useQuery({
    queryKey: ['space-unread', spaceId],
    queryFn: () => spacesApi.getSpaceUnread(spaceId!),
    enabled: Boolean(spaceId),
  });

  const mutesQuery = useQuery({
    queryKey: ['space-mutes', spaceId],
    queryFn: () => spacesApi.getMutes(spaceId!),
    enabled: Boolean(spaceId),
  });

  const channel: SpaceChannel | undefined = React.useMemo(
    () => (detailQuery.data?.channels || []).find((c) => c.id === channelId),
    [detailQuery.data?.channels, channelId]
  );

  const conversationId = channel?.conversationId || null;
  const isForumChannel = channel?.kind === 'forum';

  const isSpaceEncrypted = false;
  const channelCommandsQuery = useQuery({
    queryKey: ['channel-commands', conversationId],
    queryFn: () => listChannelCommands(conversationId!),
    enabled: Boolean(conversationId && !isSpaceEncrypted),
    staleTime: 30_000,
  });
  const messageContextApps = React.useMemo(
    () =>
      isSpaceEncrypted
        ? []
        : (channelCommandsQuery.data ?? []).filter(
            (c) => c.type === 'message_context' || c.type === 'user_context'
          ),
    [channelCommandsQuery.data, isSpaceEncrypted]
  );
  const userContextApps = React.useMemo(
    () =>
      isSpaceEncrypted
        ? []
        : (channelCommandsQuery.data ?? []).filter((c) => c.type === 'user_context'),
    [channelCommandsQuery.data, isSpaceEncrypted]
  );

  const perms = React.useMemo(
    () => parsePermissions(detailQuery.data?.myPermissions),
    [detailQuery.data?.myPermissions]
  );
  const isOwner = Boolean(detailQuery.data?.isOwner);
  const allowManageSpace = isOwner || canManageSpace(perms);
  const allowManageChannels = isOwner || canManageChannels(perms);
  const allowCreateInvites = isOwner || canCreateInvites(perms);
  const allowManageMessages = isOwner || canManageMessages(perms);
  const allowKick = isOwner || canKickMembers(perms);
  const allowBan = isOwner || canBanMembers(perms);

  const messagesQuery = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId!, { limit: 60 }),
    enabled: Boolean(conversationId && !isForumChannel),
    staleTime: 30_000,
    gcTime: 1000 * 60 * 60 * 24,
  });

  const forumQuery = useQuery({
    queryKey: ['forum-threads', conversationId, selectedForumTag || 'all'],
    queryFn: () =>
      chatApi.listForumThreads(conversationId!, {
        tag: selectedForumTag,
        limit: 30,
      }),
    enabled: Boolean(conversationId && isForumChannel),
  });

  const threadsQuery = useQuery({
    queryKey: ['channel-threads', conversationId],
    queryFn: () => chatApi.listChannelThreads(conversationId!),
    enabled: Boolean(conversationId && showThreadsModal),
  });

  const pinnedQuery = useQuery({
    queryKey: ['pinned-messages', conversationId],
    queryFn: () => chatApi.listPinnedMessages(conversationId!),
    enabled: Boolean(conversationId && showPinnedModal),
  });

  const members = React.useMemo(
    () => membersQuery.data?.members || membersQuery.data?.data || [],
    [membersQuery.data]
  );

  const memberById = React.useMemo(() => {
    const map = new Map<string, SpaceMember>();
    for (const m of members) map.set(m.userId, m);
    return map;
  }, [members]);

  const ephemeralList = useChatPrefsStore((s) =>
    conversationId ? s.ephemeralMessagesByConversation[conversationId] : undefined
  );

  const messages = React.useMemo(() => {
    const raw = messagesQuery.data?.data || [];
    const byId = new Map<string, ChatMessage>();
    for (const m of raw) {
      if (m.id) byId.set(m.id, m);
    }
    for (const em of ephemeralList || []) {
      if (em.id) byId.set(em.id, em);
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [messagesQuery.data, ephemeralList]);

  const lastMarkedReadRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!conversationId) return;
    getWsClient().subscribeChannel(conversationId);
    const lastId = [...messages].reverse().find((m) => m.id && !m.id.startsWith('temp-'))?.id;
    if (lastId && lastId !== lastMarkedReadRef.current) {
      lastMarkedReadRef.current = lastId;
      // Update unread cache locally first across all matching keys before notifying server
      queryClient.setQueriesData<any>({ queryKey: ['space-unread', spaceId] }, (old: any) => {
        if (!old || typeof old !== 'object') return old;
        if (old.unreadByChannel && typeof old.unreadByChannel === 'object') {
          return {
            ...old,
            unreadByChannel: { ...old.unreadByChannel, [conversationId]: 0 },
          };
        }
        return old;
      });
      chatApi
        .markRead(conversationId, lastId)
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: ['chat-mentions'] });
        })
        .catch(() => {
          if (lastMarkedReadRef.current === lastId) {
            lastMarkedReadRef.current = null;
          }
        });
    }
  }, [conversationId, messages, queryClient, spaceId]);

  const sendMutation = useMutation({
    mutationFn: async (opts: {
      text: string;
      replyToId?: string | null;
      editingId?: string | null;
      clientId?: string;
      tempId?: string;
    }) => {
      if (!conversationId) throw new Error('Channel has no conversation attached.');
      const trimmed = opts.text.trim();
      if (!trimmed) return null;
      if (opts.editingId) {
        await chatApi.editMessage(conversationId, opts.editingId, trimmed);
        return { edited: true, id: opts.editingId, body: trimmed };
      }
      const clientId =
        opts.clientId || `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await chatApi.sendMessageHttp(conversationId, trimmed, {
        clientId,
        replyToId: opts.replyToId || undefined,
      });
      return { edited: false, clientId, tempId: opts.tempId, message: res?.message };
    },
    onMutate: async (vars) => {
      const trimmed = vars.text.trim();
      if (!trimmed || !conversationId || vars.editingId) return undefined;
      const clientId =
        vars.clientId || `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tempId = vars.tempId || `temp-${clientId}`;
      const prevBody = body;
      const prevReply = replyTo;
      const optimistic: ChatMessage = {
        id: tempId,
        conversationId,
        senderId: profile?.userId || 'me',
        body: trimmed,
        type: 'text',
        clientId,
        replyToId: vars.replyToId || null,
        createdAt: new Date().toISOString(),
      } as ChatMessage;
      setBody('');
      setReplyTo(null);
      queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
        ['messages', conversationId],
        (old) => ({
          ...(old || {}),
          data: [...(old?.data || []), optimistic],
        })
      );
      requestAnimationFrame(() =>
        messagesListRef.current?.scrollToOffset({ offset: 0, animated: true })
      );
      return { tempId, prevBody, prevReply };
    },
    onSuccess: (res, _vars, ctx) => {
      if (!conversationId) return;
      if (res?.edited) {
        setBody('');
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
      }
    },
    onError: (err: Error, _vars, ctx) => {
      if (conversationId && ctx?.tempId) {
        queryClient.setQueryData<{ data: ChatMessage[]; nextCursor?: string | null } | undefined>(
          ['messages', conversationId],
          (old) => (old ? { ...old, data: old.data.filter((m) => m.id !== ctx.tempId) } : old)
        );
        if (ctx.prevBody) setBody(ctx.prevBody);
        if (ctx.prevReply) setReplyTo(ctx.prevReply);
      }
      showToast('Message failed', err.message || 'Could not send message.', 'error');
    },
  });

  const inviteMutation = useMutation({
    mutationFn: () => spacesApi.createInvite(spaceId!),
    onSuccess: (invite) => {
      void queryClient.invalidateQueries({ queryKey: ['space-invites', spaceId] });
      setShowChannelsDrawer(false);
      setShareTarget({
        kind: 'space_invite',
        spaceId,
        spaceName: detailQuery.data?.space.name || 'this Server',
        code: invite.code,
        url: invite.url,
      });
    },
    onError: (err: Error) => {
      showToast('Could not create invite', err.message || 'Permission denied.', 'error');
    },
  });

  const createChannelMutation = useMutation({
    mutationFn: () =>
      spacesApi.createChannel(spaceId!, {
        name: newChName.trim().toLowerCase().replace(/\s+/g, '-'),
        kind: newChKind,
        topic: newChTopic.trim() || null,
        icon: newChIcon,
        iconColor: newChIconColor,
      }),
    onSuccess: (created) => {
      setShowCreateChannel(false);
      setNewChName('');
      setNewChTopic('');
      setNewChIcon(null);
      setNewChIconColor(null);
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
      showToast('Channel created', `#${created.name}`, 'success');
      if (created.conversationId) {
        router.replace(`/spaces/${spaceId}/channels/${created.id}`);
      }
    },
    onError: (err: Error) => {
      showToast('Could not create channel', err.message || 'Permission denied.', 'error');
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: () => spacesApi.createCategory(spaceId!, { name: newCatName.trim() }),
    onSuccess: () => {
      setShowCreateCategory(false);
      setNewCatName('');
      queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
      showToast('Category created', undefined, 'success');
    },
    onError: (err: Error) => {
      showToast('Could not create category', err.message || 'Permission denied.', 'error');
    },
  });

  const createForumPostMutation = useMutation({
    mutationFn: () => {
      const tags = Array.from(
        new Set(
          forumTagsRaw
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        )
      );
      return chatApi.createForumThread(conversationId!, {
        title: forumTitle.trim(),
        body: forumBody.trim(),
        ...(tags.length > 0 ? { tags } : {}),
      });
    },
    onSuccess: (res) => {
      setShowNewForumPost(false);
      setForumTitle('');
      setForumBody('');
      setForumTagsRaw('');
      queryClient.invalidateQueries({ queryKey: ['forum-threads', conversationId] });
      setActiveThread(res.thread);
    },
    onError: (err: Error) => {
      showToast('Could not create post', err.message || 'Please try again.', 'error');
    },
  });

  const handleOpenOrCreateThread = async (msg: ChatMessage) => {
    if (!conversationId) return;
    try {
      if (msg.threadSummary?.threadConversationId) {
        const res = await chatApi.getThreadByMessage(conversationId, msg.id);
        setActiveThread(res.thread);
      } else {
        const title = msg.body.trim().slice(0, 60) || 'Thread';
        const res = await chatApi.createThread(conversationId, msg.id, title);
        queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
        setActiveThread(res.thread);
      }
    } catch (err) {
      showToast('Thread unavailable', (err as Error).message || 'Could not open thread.', 'error');
    }
  };

  const handleSelectChannel = (ch: SpaceChannel) => {
    setShowChannelsDrawer(false);
    if (ch.kind === 'voice') {
      const spaceName = detailQuery.data?.space?.name || 'Space';
      // Delay modal launch until SlideDrawer's Modal finishes dismissing on Android
      setTimeout(() => {
        void useCallStore
          .getState()
          .joinSpaceVoice({
            spaceId,
            spaceName,
            channelId: ch.id,
            channelName: ch.name,
          })
          .catch((err: Error) => {
            showToast('Voice Unavailable', err.message || 'Could not join voice channel.', 'error');
          });
      }, 150);
      return;
    }
    if (ch.id !== channelId) {
      router.replace(`/spaces/${spaceId}/channels/${ch.id}`);
    }
  };

  const unreadByChannelId = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const c of unreadQuery.data?.channels || []) {
      map.set(c.channelId, c.unreadCount);
    }
    return map;
  }, [unreadQuery.data]);

  const groupedChannels = React.useMemo(
    () =>
      groupChannelsByCategory(
        detailQuery.data?.categories || [],
        detailQuery.data?.channels || []
      ),
    [detailQuery.data?.categories, detailQuery.data?.channels]
  );

  const filteredMembers = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      (m.nickname || m.name || m.username || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const hasPresence = React.useMemo(
    () => filteredMembers.some((m) => typeof m.online === 'boolean'),
    [filteredMembers]
  );
  const onlineMembers = React.useMemo(
    () => (hasPresence ? filteredMembers.filter((m) => m.online) : filteredMembers),
    [hasPresence, filteredMembers]
  );
  const offlineMembers = React.useMemo(
    () => (hasPresence ? filteredMembers.filter((m) => !m.online) : []),
    [hasPresence, filteredMembers]
  );

  const encryptedCount = messages.filter(
    (m) => m.encryptionStatus === 'encrypted' || m.encrypted
  ).length;

  const messageSheetActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!activeActionMsg || !conversationId) return [];
    const actions: CustomSheetAction[] = [
      {
        label: 'Reply',
        icon: <Reply size={16} color="#71717a" />,
        onPress: () => {
          setReplyTo(activeActionMsg);
          setEditingMsg(null);
        },
      },
      {
        label: 'React ❤️',
        icon: <Heart size={16} color="#ef4444" />,
        onPress: () => {
          void chatApi
            .addReaction(conversationId, activeActionMsg.id, '❤️')
            .then(() => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }));
        },
      },
      {
        label: activeActionMsg.threadSummary ? 'Open Thread' : 'Start Thread',
        icon: <MessageSquare size={16} color="#3b82f6" />,
        onPress: () => {
          void handleOpenOrCreateThread(activeActionMsg);
        },
      },
      {
        label: 'Share message',
        icon: <Share2 size={16} color="#71717a" />,
        onPress: () => {
          setShareTarget({
            kind: 'message',
            body: activeActionMsg.body,
            authorName:
              activeActionMsg.senderProfile?.name || activeActionMsg.senderProfile?.username,
          });
        },
      },
    ];

    if (allowManageMessages) {
      const pinned = Boolean(activeActionMsg.pinnedAt);
      actions.push({
        label: pinned ? 'Unpin Message' : 'Pin Message',
        icon: <Pin size={16} color="#f59e0b" />,
        onPress: () => {
          const fn = pinned
            ? chatApi.unpinMessage(conversationId, activeActionMsg.id)
            : chatApi.pinMessage(conversationId, activeActionMsg.id);
          void fn.then(() => {
            queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
            showToast(pinned ? 'Message unpinned' : 'Message pinned', undefined, 'success');
          });
        },
      });
    }

    if (messageContextApps.length > 0) {
      actions.push({
        label: `Apps (${messageContextApps.length})`,
        icon: <Bot size={16} color="#6366f1" />,
        onPress: () => {
          setAppsTarget({
            commands: messageContextApps,
            messageId: activeActionMsg.id,
            userId: activeActionMsg.senderId,
            title: 'Apps',
          });
        },
      });
    }

    if (activeActionMsg.senderId === profile?.userId || allowManageMessages) {
      if (activeActionMsg.senderId === profile?.userId) {
        actions.push({
          label: 'Edit',
          icon: <Pencil size={16} color="#71717a" />,
          onPress: () => {
            setEditingMsg(activeActionMsg);
            setReplyTo(null);
            setBody(activeActionMsg.body);
          },
        });
      }
      actions.push({
        label: 'Delete',
        destructive: true,
        icon: <Trash2 size={16} color="#ef4444" />,
        onPress: () => {
          void chatApi
            .deleteMessage(conversationId, activeActionMsg.id)
            .then(() => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }));
        },
      });
    }

    return actions;
  }, [activeActionMsg, allowManageMessages, conversationId, messageContextApps, profile?.userId, queryClient]);

  const muteSheetActions: CustomSheetAction[] = [
    {
      label: mutesQuery.data?.spaceMuted ? 'Unmute Space' : 'Mute for 1 hour',
      onPress: () => {
        const dur: MuteDuration = mutesQuery.data?.spaceMuted ? null : 'hour';
        void spacesApi.muteSpace(spaceId!, dur).then(() => {
          queryClient.invalidateQueries({ queryKey: ['space-mutes', spaceId] });
          showToast(dur ? 'Space muted' : 'Space unmuted', undefined, 'success');
        });
      },
    },
    {
      label: 'Mute for 8 hours',
      onPress: () => {
        void spacesApi.muteSpace(spaceId!, '8hours').then(() => {
          queryClient.invalidateQueries({ queryKey: ['space-mutes', spaceId] });
          showToast('Muted for 8 hours', undefined, 'success');
        });
      },
    },
    {
      label: 'Mute for 1 week',
      onPress: () => {
        void spacesApi.muteSpace(spaceId!, 'week').then(() => {
          queryClient.invalidateQueries({ queryKey: ['space-mutes', spaceId] });
          showToast('Muted for 1 week', undefined, 'success');
        });
      },
    },
  ];

  const renderBentoChannelTile = (ch: SpaceChannel) => {
    const active = ch.id === channelId;
    const unread = unreadByChannelId.get(ch.id) || 0;
    const Icon =
      ch.kind === 'announcement'
        ? Megaphone
        : ch.kind === 'forum'
          ? MessageSquareText
          : Hash;
    const kindSubtitle =
      ch.topic?.trim() ||
      (ch.kind === 'announcement'
        ? 'Broadcasts'
        : ch.kind === 'forum'
          ? 'Forum threads'
          : 'Channel');

    return (
      <Pressable
        key={ch.id}
        onPress={() => handleSelectChannel(ch)}
        onLongPress={() => {
          if (allowManageChannels) {
            setShowChannelsDrawer(false);
            openEditChannelModal(ch);
          }
        }}
        className={`w-[48.5%] rounded-lg p-3 justify-between gap-2 active:opacity-80 ${
          active
            ? 'bg-light-primary/10 dark:bg-dark-primary/15 border border-light-primary/30 dark:border-dark-primary/30'
            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
        }`}
      >
        <View className="flex-row items-center justify-between gap-1">
          <ChannelIcon
            icon={ch.icon}
            iconColor={ch.iconColor}
            kind={ch.kind}
            size={16}
            color={
              active
                ? palette.primary
                : ch.kind === 'announcement'
                  ? palette.secondary
                  : palette.onSurfaceVariant
            }
          />
          <View className="flex-row items-center gap-1">
            {unread > 0 ? (
              <View
                style={{ backgroundColor: shared.infoBlue }}
                className="px-1.5 py-0.5 rounded-full"
              >
                <Text
                  style={{ color: shared.onInfoBlue }}
                  className="text-[10px] font-mono font-semibold"
                >
                  {unread}
                </Text>
              </View>
            ) : null}
            {allowManageChannels ? (
              <Pressable
                onPress={() => {
                  setShowChannelsDrawer(false);
                  openEditChannelModal(ch);
                }}
                hitSlop={8}
                className="p-0.5 rounded"
                accessibilityLabel={`Settings for ${ch.name}`}
              >
                <Settings size={12} color={palette.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <View>
          <Text
            className={`text-[13px] font-semibold ${
              active
                ? 'text-light-primary dark:text-dark-primary'
                : 'text-light-on-surface dark:text-dark-on-surface'
            }`}
            numberOfLines={1}
          >
            {ch.name}
          </Text>
          <Text
            className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
            numberOfLines={1}
          >
            {kindSubtitle}
          </Text>
        </View>
      </Pressable>
    );
  };

  const renderChannelRow = (ch: SpaceChannel) => {
    const active = ch.id === channelId;
    const unread = unreadByChannelId.get(ch.id) || 0;
    const isVoiceConnectedHere = activeVoiceChannelId === ch.id;
    const Icon =
      ch.kind === 'voice'
        ? Volume2
        : ch.kind === 'announcement'
          ? Megaphone
          : ch.kind === 'forum'
            ? MessageSquareText
            : Hash;
    return (
      <View key={ch.id} className="mx-2 mb-0.5">
        <Pressable
          onPress={() => handleSelectChannel(ch)}
          onLongPress={() => {
            if (allowManageChannels) {
              setShowChannelsDrawer(false);
              openEditChannelModal(ch);
            }
          }}
          className={`flex-row items-center justify-between rounded-lg px-2.5 py-2 ${
            active || isVoiceConnectedHere ? 'bg-zinc-800' : 'active:bg-zinc-900'
          }`}
        >
          <View className="flex-row items-center gap-2 flex-1">
            <Icon
              size={16}
              color={isVoiceConnectedHere ? '#10b981' : active ? '#f4f4f5' : '#71717a'}
            />
            <Text
              className={`text-sm ${
                isVoiceConnectedHere
                  ? 'font-semibold text-emerald-400'
                  : active
                    ? 'font-semibold text-white'
                    : unread > 0
                      ? 'font-semibold text-zinc-200'
                      : 'text-zinc-400'
              }`}
              numberOfLines={1}
            >
              {ch.name}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            {unread > 0 ? (
              <View className="rounded-full bg-red-500 px-1.5 py-0.5">
                <Text className="text-[10px] font-bold text-white">{unread}</Text>
              </View>
            ) : null}
            {allowManageChannels ? (
              <Pressable
                onPress={() => {
                  setShowChannelsDrawer(false);
                  openEditChannelModal(ch);
                }}
                hitSlop={8}
                className="p-1 rounded-md active:bg-zinc-700"
                accessibilityLabel={`Settings for ${ch.name}`}
              >
                <Settings size={13} color="#71717a" />
              </Pressable>
            ) : null}
          </View>
        </Pressable>

        {ch.kind === 'voice' ? (
          <VoiceChannelMiniList
            spaceId={spaceId}
            channelId={ch.id}
            memberById={memberById}
            currentUserId={profile?.userId}
            currentUserName={profile?.name || profile?.username}
            currentUserAvatar={profile?.avatarUrl}
          />
        ) : null}
      </View>
    );
  };

  const renderMemberRow = (
    member: SpaceMember,
    offline = false,
    variant: 'lead' | 'member' = 'member'
  ) => {
    const displayName = member.nickname || member.name || member.username || 'Member';
    const handle = member.username ? `@${member.username}` : undefined;
    const roleColor = safeRoleColor(member.topRole?.color, palette.onSurface);
    const isOnlineDot = member.online === true || (!hasPresence && !offline);

    const openProfile = () => {
      setShowMembersDrawer(false);
      router.push(`/users/${member.userId}`);
    };

    return (
      <Pressable
        key={member.userId}
        onPress={() => setModMember(member)}
        onLongPress={() => setModMember(member)}
        className={`rounded-md px-2.5 py-2.5 flex-row items-center justify-between gap-2 active:bg-light-surface-container dark:active:bg-dark-surface-container ${
          offline ? 'opacity-75' : ''
        }`}
      >
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <View className="relative">
            <View
              style={
                member.isOwner
                  ? { borderWidth: 2, borderColor: shared.storyUnviewed, borderRadius: 9999, padding: 1 }
                  : undefined
              }
            >
              <Avatar uri={member.avatarUrl || null} name={displayName} size="sm" />
            </View>
            <View
              style={{
                backgroundColor: isOnlineDot ? shared.storyUnviewed : shared.storyViewed,
              }}
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-light-surface-container-low dark:border-dark-surface-container-low"
            />
          </View>
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1.5 flex-wrap">
              <Text
                className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                style={
                  member.isOwner && !roleColor
                    ? { color: palette.secondary }
                    : roleColor
                      ? { color: roleColor }
                      : undefined
                }
                numberOfLines={1}
              >
                {displayName}
              </Text>
              {member.isOwner ? (
                <View className="px-1.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container">
                  <Text className="text-[10px] font-semibold text-light-on-secondary-container dark:text-dark-on-secondary-container">
                    Owner
                  </Text>
                </View>
              ) : member.topRole?.name ? (
                <View className="px-1.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                  <Text className="text-[10px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {member.topRole.name}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
              numberOfLines={1}
            >
              {handle || (offline ? 'Offline' : 'Active')}
            </Text>
          </View>
        </View>

        {variant === 'lead' ? (
          <Pressable
            onPress={openProfile}
            className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
          >
            <Text className="text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Message
            </Text>
          </Pressable>
        ) : !offline ? (
          <View className="flex-row items-center gap-1">
            <Pressable
              onPress={openProfile}
              className="w-7 h-7 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
              accessibilityLabel={`Message ${displayName}`}
            >
              <MessageSquare size={13} color={palette.onSurfaceVariant} />
            </Pressable>
            <Pressable
              onPress={() => setModMember(member)}
              className="w-7 h-7 rounded-full items-center justify-center"
              accessibilityLabel={`Actions for ${displayName}`}
            >
              <MoreHorizontal size={15} color={palette.onSurfaceVariant} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => setModMember(member)}
            className="w-7 h-7 rounded-full items-center justify-center"
            accessibilityLabel={`Actions for ${displayName}`}
          >
            <MoreHorizontal size={15} color={palette.onSurfaceVariant} />
          </Pressable>
        )}
      </Pressable>
    );
  };

  const reversedMessages = React.useMemo(() => [...messages].reverse(), [messages]);

  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const prev = index < reversedMessages.length - 1 ? reversedMessages[index + 1] : undefined;
    const isSystem = item.kind === 'system' || item.kind?.startsWith('system');

    if (isSystem) {
      return (
        <View className="my-1.5 px-4 flex-row items-center justify-between gap-2">
          <View className="flex-1">
            <MessageRichBody message={item} isSelf={false} />
          </View>
          <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {format(new Date(item.createdAt), 'HH:mm')}
          </Text>
        </View>
      );
    }

    const grouped = isGroupedMessage(item, prev);
    const member = memberById.get(item.senderId);
    const authorName =
      member?.nickname ||
      member?.name ||
      item.senderProfile?.name ||
      item.senderProfile?.username ||
      item.botName ||
      member?.username ||
      'Member';
    const avatarUri = item.isBot
      ? (item.botAvatarUrl ?? item.senderProfile?.avatarUrl ?? member?.avatarUrl ?? null)
      : (item.senderProfile?.avatarUrl ?? item.botAvatarUrl ?? member?.avatarUrl ?? null);
    const roleColor = safeRoleColor(member?.topRole?.color, palette.onSurface);

    return (
      <Pressable
        onLongPress={() => {
          if (item.deleted) return;
          const parsedSticker =
            item.kind === 'sticker' || item.body?.includes('"stickerId"')
              ? parseStickerMessageBody(item.body)
              : null;
          if (parsedSticker) {
            setStickerHold({ sticker: parsedSticker, message: item });
          } else {
            setActiveActionMsg(item);
          }
        }}
        className={`mx-4 rounded-lg ${
          grouped
            ? 'mt-0.5 px-3 py-1.5 active:bg-light-surface-container-low/80 dark:active:bg-dark-surface-container-low/80'
            : 'mt-2.5 p-3 bg-light-surface-container-low/65 dark:bg-dark-surface-container-low/65 active:bg-light-surface-container/80 dark:active:bg-dark-surface-container/80'
        }`}
      >
        {item.replyTo ? (
          <View className="ml-11 mb-1.5 border-l-2 border-light-secondary dark:border-dark-secondary pl-2">
            <Text
              className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
              numberOfLines={1}
            >
              {item.replyTo.deleted ? 'Message deleted' : formatMessagePreview(item.replyTo.body)}
            </Text>
          </View>
        ) : null}

        {grouped ? (
          <View className="flex-row items-start gap-3">
            <Text className="w-9 text-center font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant pt-0.5">
              {format(new Date(item.createdAt), 'HH:mm')}
            </Text>
            <View className="flex-1 min-w-0">
              <MessageRichBody
                message={item}
                isSelf={false}
                showBotHeader={false}
                onStickerPress={(st) => setStickerHold({ sticker: st, message: item })}
                onStickerLongPress={(st) => setStickerHold({ sticker: st, message: item })}
              />
              {item.editedAt && !item.deleted ? (
                <Text className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  (edited)
                </Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View className="flex-row items-start">
            <Pressable
              onPress={() => router.push(`/users/${item.senderId}`)}
              className="mr-3 mt-0.5"
            >
              <Avatar uri={avatarUri} name={authorName} size="md" />
            </Pressable>
            <View className="flex-1 min-w-0">
              <View className="flex-row items-baseline gap-2 flex-wrap">
                <Pressable onPress={() => router.push(`/users/${item.senderId}`)}>
                  <Text
                    className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                    style={roleColor ? { color: roleColor } : undefined}
                  >
                    {authorName}
                  </Text>
                </Pressable>
                {member?.topRole?.name ? (
                  <View className="px-1.5 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container">
                    <Text className="text-[10px] font-semibold text-light-secondary dark:text-dark-secondary">
                      {member.topRole.name}
                    </Text>
                  </View>
                ) : null}
                {(item.isBot || item.kind === 'bot') && (
                  <View className="rounded-sm bg-info-blue px-1.5 py-0.5">
                    <Text className="font-mono text-[9px] font-bold text-on-info-blue uppercase">
                      BOT
                    </Text>
                  </View>
                )}
                <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {format(new Date(item.createdAt), 'HH:mm')}
                </Text>
                {item.pinnedAt ? <Pin size={11} color={shared.warning} /> : null}
              </View>
              <View className="mt-1">
                <MessageRichBody
                  message={item}
                  isSelf={false}
                  showBotHeader={false}
                  onStickerPress={(st) => setStickerHold({ sticker: st, message: item })}
                  onStickerLongPress={(st) => setStickerHold({ sticker: st, message: item })}
                />
                {item.editedAt && !item.deleted ? (
                  <Text className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    (edited)
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        )}

        {(item.threadSummary || (item.reactions && item.reactions.length > 0)) ? (
          <View className="ml-12 mt-1.5 flex-row flex-wrap items-center gap-1.5">
            {item.reactions?.map((rx) => (
              <Pressable
                key={rx.emoji}
                onPress={() =>
                  conversationId &&
                  chatApi
                    .addReaction(conversationId, item.id, rx.emoji)
                    .then(() =>
                      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
                    )
                }
                className="flex-row items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-0.5"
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
                <Text className="font-mono text-[11px] font-medium text-light-on-surface dark:text-dark-on-surface">
                  {rx.count}
                </Text>
              </Pressable>
            ))}

            {item.threadSummary ? (
              <Pressable
                onPress={() => {
                  void handleOpenOrCreateThread(item);
                }}
                className="flex-row items-center gap-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-2.5 py-0.5"
              >
                <MessageSquare size={11} color={shared.infoBlue} />
                <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {item.threadSummary.messageCount}{' '}
                  {item.threadSummary.messageCount === 1 ? 'reply' : 'replies'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Pressable>
    );
  };

  const welcomeHeader = (
    <View className="mx-4 mt-3 mb-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 flex-row items-start gap-3">
      <SpaceIconBadge space={detailQuery.data?.space} size="md" />
      <View className="flex-1 min-w-0 gap-1">
        <View className="flex-row items-center gap-2 flex-wrap">
          <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
            Welcome to #{channel?.name || 'channel'}
          </Text>
        </View>
        <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {channel?.topic || `This is the start of #${channel?.name || 'channel'}. Hold any message to reply, react, or pin.`}
        </Text>
      </View>
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <GestureDetector gesture={drawerSwipeGesture}>
      <View className="flex-1">
      {/* Top Channel Header */}
      <View
        style={{ backgroundColor: palette.headerGlassBg }}
        className="flex-row items-center justify-between px-3 py-2.5 border-b border-light-outline-variant/25 dark:border-dark-outline-variant/25"
      >
        <View className="flex-row items-center gap-1.5 flex-1 mr-2">
          <Pressable
            onPress={() => setShowChannelsDrawer(true)}
            accessibilityLabel="Open channels drawer"
            className="w-9 h-9 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
          >
            <Menu size={19} color={palette.onSurface} />
          </Pressable>
          <Pressable
            onPress={() => router.back()}
            accessibilityLabel="Back to Spaces"
            className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container"
          >
            <ArrowLeft size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1">
              <ChannelIcon
                icon={channel?.icon}
                iconColor={channel?.iconColor}
                kind={channel?.kind || 'text'}
                size={15}
                color={palette.onSurfaceVariant}
              />
              <Text
                className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface shrink"
                numberOfLines={1}
              >
                {channel?.name || 'channel'}
              </Text>
            </View>
            <Text
              className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
              numberOfLines={1}
            >
              {channel?.topic || `This is the start of #${channel?.name || 'channel'}.`}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-0.5 rounded-full bg-light-surface-container/75 dark:bg-dark-surface-container/75 p-1">
          {!isForumChannel ? (
            <>
              <Pressable
                onPress={() => setShowThreadsModal(true)}
                accessibilityLabel="Channel threads"
                className="w-8 h-8 rounded-full items-center justify-center active:opacity-75"
              >
                <MessageSquare size={16} color={palette.onSurfaceVariant} />
              </Pressable>
              <Pressable
                onPress={() => setShowPinnedModal(true)}
                accessibilityLabel="Pinned messages"
                className="w-8 h-8 rounded-full items-center justify-center active:opacity-75"
              >
                <Pin size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </>
          ) : null}
          <Pressable
            onPress={() => setShowMembersDrawer(true)}
            accessibilityLabel="Members drawer"
            className="w-8 h-8 rounded-full items-center justify-center active:opacity-75"
          >
            <Users size={16} color={palette.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>

      {isForumChannel && conversationId ? (
        <View className="flex-1 bg-light-surface dark:bg-dark-surface">
          <View className="flex-row items-center justify-between px-4 py-3 border-b border-light-outline-variant/30 dark:border-dark-outline-variant/30">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 pr-3"
            >
              <Pressable
                onPress={() => setSelectedForumTag(undefined)}
                className={`rounded-full px-3.5 py-1.5 ${
                  !selectedForumTag
                    ? 'bg-light-primary dark:bg-dark-primary'
                    : 'bg-light-surface-container dark:bg-dark-surface-container'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    !selectedForumTag
                      ? 'text-white dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  All
                </Text>
              </Pressable>
              {(forumQuery.data?.availableTags || []).map((tag) => {
                const active = selectedForumTag === tag;
                return (
                  <Pressable
                    key={tag}
                    onPress={() => setSelectedForumTag(active ? undefined : tag)}
                    className={`rounded-full px-3.5 py-1.5 ${
                      active
                        ? 'bg-light-primary dark:bg-dark-primary'
                        : 'bg-light-surface-container dark:bg-dark-surface-container'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-white dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      #{tag}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              onPress={() => setShowNewForumPost(true)}
              className="rounded-full bg-light-primary dark:bg-dark-primary px-3.5 py-1.5 flex-row items-center gap-1"
            >
              <Plus size={14} color={palette.onPrimary} />
              <Text className="text-xs font-semibold text-white dark:text-dark-on-primary">
                New Post
              </Text>
            </Pressable>
          </View>

          {forumQuery.isLoading ? (
            <ActivityIndicator className="my-12" color={palette.primary} />
          ) : (
            <FlatList
              data={forumQuery.data?.threads || []}
              keyExtractor={(t) => t.threadConversationId}
              contentContainerStyle={{ padding: 16, gap: 12 }}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => setActiveThread(item)}
                  className="rounded-lg border border-light-outline-variant/50 dark:border-dark-outline-variant/40 bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-1.5"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface flex-1">
                      {item.title || 'Discussion'}
                    </Text>
                    <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.messageCount} replies
                    </Text>
                  </View>
                  {item.starterMessage?.body ? (
                    <Text
                      className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      numberOfLines={2}
                    >
                      {item.starterMessage.body}
                    </Text>
                  ) : null}
                  <Text className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                    Started by @{item.author?.username || 'member'}
                  </Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <Text className="py-16 text-center text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No forum posts yet. Tap New Post to start one.
                </Text>
              }
            />
          )}
        </View>
      ) : (
        <KeyboardShiftView
          mode="screen"
          className="bg-light-surface dark:bg-dark-surface"
          onKeyboardShow={() => messagesListRef.current?.scrollToOffset({ offset: 0, animated: true })}
        >
          {detailQuery.isLoading || messagesQuery.isLoading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator />
            </View>
          ) : !conversationId ? (
            channel?.kind === 'voice' ? (
              <View className="flex-1 items-center justify-center px-6 gap-4">
                <View className="w-16 h-16 rounded-2xl bg-emerald-500/15 items-center justify-center">
                  <Volume2 size={30} color={shared.storyUnviewed} />
                </View>
                <View className="items-center gap-1">
                  <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                    {channel.name}
                  </Text>
                  <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    {channel.topic || 'Join this voice room to talk, listen, or share video.'}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2.5">
                  <Button
                    title={activeVoiceChannelId === channel.id ? 'Open Voice Room' : 'Join Voice'}
                    onPress={() => {
                      void useCallStore
                        .getState()
                        .joinSpaceVoice({
                          spaceId: spaceId!,
                          spaceName: detailQuery.data?.space.name || 'Space',
                          channelId: channel.id,
                          channelName: channel.name,
                        })
                        .catch((err: Error) => {
                          showToast(
                            'Voice Unavailable',
                            err.message || 'Could not join voice channel.',
                            'error'
                          );
                        });
                    }}
                  />
                  {activeVoiceChannelId === channel.id ? (
                    <Button
                      title="Leave"
                      variant="destructive"
                      onPress={() => {
                        void useCallStore.getState().leaveSpaceVoice();
                      }}
                    />
                  ) : null}
                </View>
              </View>
            ) : (
              <View className="flex-1 items-center justify-center px-6">
                <Text className="text-sm font-medium text-zinc-500 text-center">
                  This channel does not support text messages.
                </Text>
              </View>
            )
          ) : (
            <FlatList
              ref={messagesListRef}
              data={reversedMessages}
              inverted
              keyExtractor={(item) => item.id}
              renderItem={renderMessage}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
              ListFooterComponent={welcomeHeader}
              contentContainerStyle={{ paddingBottom: 16 }}
              onRefresh={async () => {
                setManualRefreshing(true);
                try {
                  await messagesQuery.refetch();
                } finally {
                  setManualRefreshing(false);
                }
              }}
              refreshing={manualRefreshing}
            />
          )}

          {/* Full-Width Borderless Compose Deck */}
          <View className="bg-light-surface dark:bg-dark-surface">
            {!editingMsg && (
              <SlashCommandBar
                conversationId={conversationId}
                spaceId={spaceId}
                userPermissions={detailQuery.data?.myPermissions}
                isSpaceOwner={detailQuery.data?.isOwner}
                body={body}
                isEncrypted={false}
                onClearText={() => setBody('')}
              />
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

            {!editingMsg && (
              <MentionSuggestionsBar
                text={body}
                onSelectUsername={(next) => setBody(next)}
              />
            )}

            {pendingSticker && !editingMsg && (
              <View className="mx-3 mb-2 flex-row items-center justify-between rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container px-3 py-2 gap-2">
                <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                  <Image
                    source={{ uri: normalizeMediaUrl(pendingSticker.fileUrl, serverConfig) }}
                    className="w-11 h-11 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high"
                    resizeMode="contain"
                  />
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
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
                  onPress={async () => {
                    if (!conversationId || !pendingSticker || sendingSticker) return;
                    setSendingSticker(true);
                    try {
                      await chatApi.sendStickerMessage(conversationId, pendingSticker.id, replyTo?.id);
                      setPendingSticker(null);
                      setReplyTo(null);
                      requestAnimationFrame(() =>
                        messagesListRef.current?.scrollToOffset({ offset: 0, animated: true })
                      );
                      void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
                      setTimeout(() => messagesListRef.current?.scrollToOffset({ offset: 0, animated: true }), 120);
                    } catch (err: unknown) {
                      showToast(
                        'Sticker failed',
                        err instanceof Error ? err.message : 'Could not send sticker',
                        'error'
                      );
                    } finally {
                      setSendingSticker(false);
                    }
                  }}
                />
                <Pressable onPress={() => setPendingSticker(null)} className="p-1">
                  <X size={16} color={palette.onSurfaceVariant} />
                </Pressable>
              </View>
            )}

            {replyTo || editingMsg ? (
              <View className="bg-light-surface-container dark:bg-dark-surface-container px-4 py-1.5 flex-row items-center justify-between gap-2">
                <Text
                  className="text-xs font-medium text-light-secondary dark:text-dark-secondary flex-1"
                  numberOfLines={1}
                >
                  {editingMsg
                    ? `Editing: ${editingMsg.body}`
                    : `Replying to: ${formatMessagePreview(replyTo?.body)}`}
                </Text>
                <Pressable
                  onPress={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    setBody('');
                  }}
                  className="p-0.5"
                >
                  <X size={14} color={palette.onSurfaceVariant} />
                </Pressable>
              </View>
            ) : null}

            <View className="rounded-t-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 px-4 pt-3 pb-3 gap-2">
              {!isRecordingVoice && (
                <TextInput
                  value={body}
                  onChangeText={setBody}
                  placeholder={`Message #${channel?.name || 'channel'} or /commands...`}
                  placeholderTextColor={palette.onSurfaceVariant}
                  multiline
                  textAlignVertical="top"
                  className="min-h-[56px] max-h-36 text-[15px] text-light-on-surface dark:text-dark-on-surface py-1"
                />
              )}

              <View className="flex-row items-center justify-between gap-2">
                {!isRecordingVoice && (
                <View className="flex-row items-center gap-3">
                  {!editingMsg && conversationId ? (
                    <>
                      <Pressable
                        onPress={() => setAttachSheetOpen(true)}
                        className="flex-row items-center gap-1 py-1 active:opacity-75"
                        accessibilityLabel="Share attachment or location"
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
                  ) : null}
                </View>
                )}

                <View className={isRecordingVoice ? 'flex-1 flex-row items-center' : 'flex-row items-center gap-2'}>
                  {!editingMsg && !body.trim() && conversationId ? (
                    <VoiceNoteRecorder
                      disabled={!conversationId}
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
                        } finally {
                          setUploadProgress(null);
                        }
                      }}
                    />
                  ) : null}
                  {!isRecordingVoice && (
                  <Pressable
                    disabled={!body.trim() || sendMutation.isPending || !conversationId}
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
                    body.trim()
                      ? 'bg-light-primary dark:bg-dark-primary'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high opacity-60'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      body.trim()
                        ? 'text-white dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Send
                  </Text>
                  <ArrowUp
                    size={13}
                    color={body.trim() ? palette.onPrimary : palette.onSurfaceVariant}
                  />
                </Pressable>
                  )}
                </View>
              </View>
            </View>
          </View>
        </KeyboardShiftView>
      )}
      </View>
      </GestureDetector>

      {/* Channel Drawer — Large Space Hub / Voice Rooms / Search */}
      <SlideDrawer
        visible={showChannelsDrawer}
        side="left"
        widthFraction={0.92}
        maxWidth={390}
        onClose={() => setShowChannelsDrawer(false)}
      >
        {(() => {
          const allChannels = detailQuery.data?.channels || [];
          const nonVoiceChannels = allChannels.filter((c) => c.kind !== 'voice');
          const voiceChannels = allChannels.filter((c) => c.kind === 'voice');
          const currentSpace = detailQuery.data?.space;
          const queryNorm = hubSearch.trim().toLowerCase();
          const isSearching = queryNorm.length > 0;

          const matchedRooms = isSearching
            ? nonVoiceChannels.filter(
                (c) =>
                  c.name.toLowerCase().includes(queryNorm) ||
                  (c.topic || '').toLowerCase().includes(queryNorm)
              )
            : [];
          const matchedVoice = isSearching
            ? voiceChannels.filter(
                (c) =>
                  c.name.toLowerCase().includes(queryNorm) ||
                  (c.topic || '').toLowerCase().includes(queryNorm)
              )
            : [];
          const matchedMessages = isSearching
            ? messages
                .filter((m) => (m.body || '').toLowerCase().includes(queryNorm))
                .slice(-6)
                .reverse()
            : [];

          const uncategorizedRooms = groupedChannels.uncategorized.filter(
            (c) => c.kind !== 'voice'
          );

          return (
            <View className="flex-1 bg-light-surface dark:bg-dark-surface h-full pt-12">
              {/* 1. TOP HORIZONTAL SPACE PILL SWITCHER */}
              <View className="px-3.5 pb-2.5 flex-row items-center gap-2">
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, alignItems: 'center' }}
                  className="flex-1"
                >
                  {(mySpacesQuery.data || (currentSpace ? [currentSpace] : [])).map((sp) => {
                    const active = sp.id === spaceId;
                    return (
                      <Pressable
                        key={sp.id}
                        onPress={() => {
                          setShowChannelsDrawer(false);
                          if (sp.id !== spaceId) {
                            router.replace(`/spaces/${sp.id}` as never);
                          }
                        }}
                        className={`flex-row items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }`}
                      >
                        <SpaceIconBadge space={sp} size="xs" active={active} />
                        <Text
                          className={`text-xs font-semibold max-w-[110px] ${
                            active
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                          numberOfLines={1}
                        >
                          {sp.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => {
                      setShowChannelsDrawer(false);
                      router.push('/(tabs)/spaces' as never);
                    }}
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                    accessibilityLabel="All Spaces"
                  >
                    <LayoutGrid size={15} color={palette.onSurface} />
                  </Pressable>
                </ScrollView>
                <Pressable
                  onPress={() => setShowChannelsDrawer(false)}
                  className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                  accessibilityLabel="Close drawer"
                >
                  <X size={16} color={palette.onSurfaceVariant} />
                </Pressable>
              </View>

              {/* MAIN SCROLLABLE HUB BODY */}
              <ScrollView
                className="flex-1"
                contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 88, gap: 14 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {!isSearching ? (
                  <>
                    {/* 2. HERO SPACE IDENTITY CARD */}
                    <View className="rounded-lg overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-3">
                      {currentSpace?.bannerUrl ? (
                        <Image
                          source={{ uri: currentSpace.bannerUrl }}
                          className="absolute inset-0 w-full h-full opacity-20"
                          resizeMode="cover"
                        />
                      ) : null}
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                          <SpaceIconBadge space={currentSpace} size="md" />
                          <View className="flex-1 min-w-0">
                            <View className="flex-row items-center gap-1">
                              <Text
                                className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                                numberOfLines={1}
                              >
                                {currentSpace?.name || 'Space'}
                              </Text>
                              {currentSpace?.verified ? (
                                <BadgeCheck size={15} color={shared.infoBlue} />
                              ) : null}
                            </View>
                            <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {currentSpace?.memberCount || members.length} members ·{' '}
                              {allChannels.length} channels
                            </Text>
                          </View>
                        </View>
                        {allowManageSpace || allowCreateInvites ? (
                          <Pressable
                            onPress={() => {
                              setShowChannelsDrawer(false);
                              setShowAdminModal(true);
                            }}
                            className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                            accessibilityLabel="Space settings"
                          >
                            <Settings size={15} color={palette.onSurface} />
                          </Pressable>
                        ) : null}
                      </View>

                      {/* Quick Action Pills */}
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {allowCreateInvites ? (
                          <Pressable
                            onPress={() => inviteMutation.mutate()}
                            className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                          >
                            <UserPlus size={13} color={palette.onSurface} />
                            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                              Invite
                            </Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => {
                            setShowChannelsDrawer(false);
                            setShowMuteSheet(true);
                          }}
                          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                        >
                          <BellOff
                            size={13}
                            color={
                              mutesQuery.data?.spaceMuted ? palette.secondary : palette.onSurface
                            }
                          />
                          <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {mutesQuery.data?.spaceMuted ? 'Muted' : 'Mute'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setShowChannelsDrawer(false);
                            setNicknameInput(memberById.get(profile?.userId || '')?.nickname || '');
                            setShowNicknameModal(true);
                          }}
                          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                        >
                          <Pencil size={13} color={palette.onSurface} />
                          <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                            Nickname
                          </Text>
                        </Pressable>
                        {allowManageChannels ? (
                          <>
                            <Pressable
                              onPress={() => {
                                setShowChannelsDrawer(false);
                                setShowCreateChannel(true);
                              }}
                              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                            >
                              <Plus size={13} color={palette.onSurface} />
                              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                                Channel
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                setShowChannelsDrawer(false);
                                setShowCreateCategory(true);
                              }}
                              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                            >
                              <FolderPlus size={13} color={palette.onSurface} />
                              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                                Category
                              </Text>
                            </Pressable>
                          </>
                        ) : null}
                        {!isOwner ? (
                          <Pressable
                            onPress={() => {
                              setShowChannelsDrawer(false);
                              setConfirmLeaveOpen(true);
                            }}
                            className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/15"
                          >
                            <LogOut size={13} color={palette.error} />
                            <Text className="text-xs font-semibold text-red-400">Leave</Text>
                          </Pressable>
                        ) : null}
                      </ScrollView>
                    </View>

                    {/* 3. HORIZONTAL LIVE VOICE STRIP */}
                    {voiceChannels.length > 0 ? (
                      <View className="gap-1.5">
                        <View className="flex-row items-center justify-between px-0.5">
                          <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Voice Rooms
                          </Text>
                          <Text
                            style={{ color: shared.storyUnviewed }}
                            className="text-[11px] font-mono font-medium"
                          >
                            {voiceChannels.length} rooms
                          </Text>
                        </View>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 8 }}
                        >
                          {voiceChannels.map((vc) => (
                            <VoiceHubRoomCard
                              key={vc.id}
                              spaceId={spaceId!}
                              channel={vc}
                              memberById={memberById}
                              currentUserId={profile?.userId}
                              currentUserName={profile?.name}
                              currentUserAvatar={profile?.avatarUrl}
                              isConnectedHere={activeVoiceChannelId === vc.id}
                              compact
                              onJoin={() => handleSelectChannel(vc)}
                              onLongPress={() => {
                                if (allowManageChannels) {
                                  setShowChannelsDrawer(false);
                                  openEditChannelModal(vc);
                                }
                              }}
                            />
                          ))}
                        </ScrollView>
                      </View>
                    ) : null}

                    {/* 4. SEGMENTED PILL SWITCHER: ROOMS & FORUMS | VOICE ROOMS */}
                    <View className="flex-row gap-1 bg-light-surface-container dark:bg-dark-surface-container rounded-full p-1">
                      <Pressable
                        onPress={() => setHubTab('rooms')}
                        className={`flex-1 py-2 rounded-full items-center ${
                          hubTab === 'rooms' ? 'bg-light-primary dark:bg-dark-primary' : ''
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            hubTab === 'rooms'
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          Rooms & Forums ({nonVoiceChannels.length})
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setHubTab('voice')}
                        className={`flex-1 py-2 rounded-full items-center ${
                          hubTab === 'voice' ? 'bg-light-primary dark:bg-dark-primary' : ''
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            hubTab === 'voice'
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          Voice Rooms ({voiceChannels.length})
                        </Text>
                      </Pressable>
                    </View>

                    {/* 5A. ROOMS & FORUMS PANEL (2-COL BENTO GRID + COLLAPSIBLE CATEGORIES) */}
                    {hubTab === 'rooms' ? (
                      <View className="gap-3.5">
                        {uncategorizedRooms.length > 0 ? (
                          <View className="flex-row flex-wrap justify-between gap-y-2">
                            {uncategorizedRooms.map(renderBentoChannelTile)}
                          </View>
                        ) : null}

                        {groupedChannels.categorized.map(({ category, channels: catChannels }) => {
                          const roomList = catChannels.filter((c) => c.kind !== 'voice');
                          if (roomList.length === 0) return null;
                          const collapsed = collapsedCategoryIds.has(category.id);

                          return (
                            <View key={category.id} className="gap-2">
                              <View className="flex-row items-center justify-between px-0.5">
                                <Pressable
                                  onPress={() => toggleCategoryCollapsed(category.id)}
                                  className="flex-row items-center gap-1.5 flex-1 py-1"
                                >
                                  {collapsed ? (
                                    <ChevronRight size={15} color={palette.onSurfaceVariant} />
                                  ) : (
                                    <ChevronDown size={15} color={palette.onSurfaceVariant} />
                                  )}
                                  <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {category.name}
                                  </Text>
                                  <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    {roomList.length}
                                  </Text>
                                </Pressable>
                                {allowManageChannels ? (
                                  <Pressable
                                    onPress={() => {
                                      setShowChannelsDrawer(false);
                                      setEditingCategory({ id: category.id, name: category.name });
                                      setEditCatName(category.name);
                                    }}
                                    hitSlop={8}
                                    className="p-1"
                                  >
                                    <Pencil size={12} color={palette.onSurfaceVariant} />
                                  </Pressable>
                                ) : null}
                              </View>
                              {!collapsed ? (
                                <View className="flex-row flex-wrap justify-between gap-y-2">
                                  {roomList.map(renderBentoChannelTile)}
                                </View>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      /* 5B. VOICE ROOMS TAB PANEL */
                      <View className="gap-2.5">
                        {voiceChannels.length === 0 ? (
                          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
                            <Volume2 size={22} color={palette.onSurfaceVariant} />
                            <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                              No voice rooms yet
                            </Text>
                            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                              Create a voice channel to start live audio rooms.
                            </Text>
                          </View>
                        ) : (
                          voiceChannels.map((vc) => (
                            <VoiceHubRoomCard
                              key={vc.id}
                              spaceId={spaceId!}
                              channel={vc}
                              memberById={memberById}
                              currentUserId={profile?.userId}
                              currentUserName={profile?.name}
                              currentUserAvatar={profile?.avatarUrl}
                              isConnectedHere={activeVoiceChannelId === vc.id}
                              onJoin={() => handleSelectChannel(vc)}
                              onLongPress={() => {
                                if (allowManageChannels) {
                                  setShowChannelsDrawer(false);
                                  openEditChannelModal(vc);
                                }
                              }}
                            />
                          ))
                        )}
                      </View>
                    )}
                  </>
                ) : (
                  /* 6. SPACE CHANNEL & MESSAGE SEARCH RESULTS */
                  <View className="gap-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Results for “{hubSearch.trim()}”
                      </Text>
                      <Pressable onPress={() => setHubSearch('')}>
                        <Text className="text-xs font-semibold text-light-primary dark:text-dark-primary">
                          Clear
                        </Text>
                      </Pressable>
                    </View>

                    {/* Rooms & Forums Matches */}
                    {matchedRooms.length > 0 ? (
                      <View className="gap-2">
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Rooms & Forums · {matchedRooms.length}
                        </Text>
                        {matchedRooms.map((ch) => {
                          const Icon =
                            ch.kind === 'announcement'
                              ? Megaphone
                              : ch.kind === 'forum'
                                ? MessageSquareText
                                : Hash;
                          return (
                            <Pressable
                              key={ch.id}
                              onPress={() => handleSelectChannel(ch)}
                              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 flex-row items-center justify-between gap-2 active:opacity-80"
                            >
                              <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                                <View className="w-8 h-8 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
                                  <Icon size={16} color={palette.secondary} />
                                </View>
                                <View className="flex-1 min-w-0">
                                  <Text
                                    className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                                    numberOfLines={1}
                                  >
                                    {ch.name}
                                  </Text>
                                  <Text
                                    className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                                    numberOfLines={1}
                                  >
                                    {ch.topic || ch.kind}
                                  </Text>
                                </View>
                              </View>
                              <ChevronRight size={15} color={palette.onSurfaceVariant} />
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    {/* Voice Room Matches */}
                    {matchedVoice.length > 0 ? (
                      <View className="gap-2">
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Voice Rooms · {matchedVoice.length}
                        </Text>
                        {matchedVoice.map((vc) => (
                          <VoiceHubRoomCard
                            key={vc.id}
                            spaceId={spaceId!}
                            channel={vc}
                            memberById={memberById}
                            currentUserId={profile?.userId}
                            currentUserName={profile?.name}
                            currentUserAvatar={profile?.avatarUrl}
                            isConnectedHere={activeVoiceChannelId === vc.id}
                            onJoin={() => handleSelectChannel(vc)}
                          />
                        ))}
                      </View>
                    ) : null}

                    {/* Recent Message Matches */}
                    {matchedMessages.length > 0 ? (
                      <View className="gap-2">
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Recent Messages · {matchedMessages.length}
                        </Text>
                        {matchedMessages.map((msg) => {
                          const sender = memberById.get(msg.senderId);
                          return (
                            <Pressable
                              key={msg.id}
                              onPress={() => setShowChannelsDrawer(false)}
                              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 gap-1 active:opacity-80"
                            >
                              <View className="flex-row items-center justify-between gap-2">
                                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                                  {sender?.nickname || sender?.name || sender?.username || 'Member'}
                                </Text>
                                <Text className="text-[10px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {format(new Date(msg.createdAt), 'MMM d, h:mm a')}
                                </Text>
                              </View>
                              <Text
                                className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                                numberOfLines={2}
                              >
                                {msg.body}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    {matchedRooms.length === 0 &&
                    matchedVoice.length === 0 &&
                    matchedMessages.length === 0 ? (
                      <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-1.5">
                        <Search size={20} color={palette.onSurfaceVariant} />
                        <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                          No matches found
                        </Text>
                        <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                          Try another channel name, topic, or message keyword.
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </ScrollView>

              {/* 7. CONNECTED VOICE BAR + FIXED BOTTOM JUMP / SEARCH BAR */}
              {activeVoice ? (
                <View
                  className={`absolute bottom-20 left-3.5 right-3.5 rounded-2xl px-3.5 py-2.5 flex-row items-center justify-between gap-2 shadow-lg ${
                    voiceConnectionState === 'reconnecting'
                      ? 'bg-amber-600/95'
                      : 'bg-emerald-600/95'
                  }`}
                >
                  <Pressable
                    onPress={() => {
                      setShowChannelsDrawer(false);
                      setTimeout(() => {
                        useCallStore.getState().setMinimized(false);
                      }, 150);
                    }}
                    className="flex-1 min-w-0"
                  >
                    <Text className="text-xs font-bold text-white" numberOfLines={1}>
                      {voiceConnectionState === 'reconnecting'
                        ? `Reconnecting · #${activeVoice.channelName}`
                        : `Voice Connected · #${activeVoice.channelName}`}
                    </Text>
                    <Text className="text-[11px] text-white/90" numberOfLines={1}>
                      {voiceConnectionState === 'reconnecting'
                        ? 'Restoring connection · Tap to open'
                        : voiceScreenSharing
                          ? 'Sharing Screen · Tap to open'
                          : voiceDeafened
                            ? 'Deafened · Tap to open'
                            : voiceMicMuted
                              ? 'Mic muted · Tap to open'
                              : 'Live audio · Tap to open'}
                    </Text>
                  </Pressable>
                  <View className="flex-row items-center gap-1.5">
                    {voiceMicMuted ? (
                      <View className="w-7 h-7 rounded-full bg-black/25 items-center justify-center">
                        <MicOff size={14} color="#fecaca" />
                      </View>
                    ) : (
                      <View className="w-7 h-7 rounded-full bg-black/20 items-center justify-center">
                        <Mic size={14} color="#ffffff" />
                      </View>
                    )}
                    <Pressable
                      onPress={() => {
                        void useCallStore.getState().leaveSpaceVoice();
                      }}
                      className="w-8 h-8 rounded-full bg-red-600/90 items-center justify-center"
                      accessibilityLabel="Disconnect from voice"
                    >
                      <PhoneOff size={14} color="#ffffff" />
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <View className="absolute bottom-5 left-3.5 right-3.5 bg-light-surface-container-high/95 dark:bg-dark-surface-container-high/95 rounded-full px-3.5 py-2 flex-row items-center gap-2 border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                <Search size={15} color={palette.onSurfaceVariant} />
                <TextInput
                  value={hubSearch}
                  onChangeText={setHubSearch}
                  placeholder={`Jump to ${allChannels.length} channels...`}
                  placeholderTextColor={palette.onSurfaceVariant}
                  className="flex-1 text-xs text-light-on-surface dark:text-dark-on-surface py-0"
                  returnKeyType="search"
                />
                {isSearching ? (
                  <Pressable onPress={() => setHubSearch('')} className="px-1.5 py-0.5">
                    <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Clear
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setShowChannelsDrawer(false)}
                    className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                  >
                    <Text className="text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Close
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })()}
      </SlideDrawer>

      {/* Member List Drawer — Space Members Hub */}
      <SlideDrawer
        visible={showMembersDrawer}
        side="right"
        widthFraction={0.90}
        maxWidth={370}
        onClose={() => setShowMembersDrawer(false)}
      >
        {(() => {
          const currentSpace = detailQuery.data?.space;
          const mq = memberSearch.trim().toLowerCase();
          const filteredBots = mq
            ? installedBots.filter((b) => (b.name || '').toLowerCase().includes(mq))
            : installedBots;

          const leadsMembers = onlineMembers.filter(
            (m) => m.isOwner || Boolean(m.topRole?.name)
          );
          const regularOnlineMembers = onlineMembers.filter(
            (m) => !m.isOwner && !m.topRole?.name
          );
          const allCount = filteredMembers.length + filteredBots.length;

          const showOnlineSections = memberFilter === 'all' || memberFilter === 'online';
          const showBotsSection = memberFilter === 'all' || memberFilter === 'bot';
          const showOfflineSection = memberFilter === 'all' || memberFilter === 'offline';

          return (
            <View className="flex-1 bg-light-surface dark:bg-dark-surface h-full pt-12">
              {/* 1. HEADER */}
              <View className="px-4 pb-3 flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                  <SpaceIconBadge space={currentSpace} size="md" />
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
                      Members
                    </Text>
                    <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {currentSpace?.memberCount || members.length} members ·{' '}
                      {hasPresence ? `${onlineMembers.length} online` : `${filteredMembers.length} active`}
                    </Text>
                  </View>
                </View>

                {allowCreateInvites ? (
                  <Pressable
                    onPress={() => inviteMutation.mutate()}
                    className="px-3 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary flex-row items-center gap-1"
                  >
                    <UserPlus size={13} color={palette.onPrimary} />
                    <Text className="text-xs font-semibold text-light-on-primary dark:text-dark-on-primary">
                      Invite
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setShowMembersDrawer(false)}
                    className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center"
                  >
                    <X size={16} color={palette.onSurfaceVariant} />
                  </Pressable>
                )}
              </View>

              {/* 2. SEGMENTED FILTER PILLS */}
              <View className="pb-2.5">
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
                >
                  {(
                    [
                      { key: 'all', label: `All (${allCount})` },
                      { key: 'online', label: `Online (${onlineMembers.length})` },
                      { key: 'bot', label: `Bots (${filteredBots.length})` },
                      { key: 'offline', label: `Offline (${offlineMembers.length})` },
                    ] as const
                  ).map((f) => {
                    const active = memberFilter === f.key;
                    return (
                      <Pressable
                        key={f.key}
                        onPress={() => setMemberFilter(f.key)}
                        className={`px-3 py-1.5 rounded-full ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active
                              ? 'text-light-on-primary dark:text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* 3. MEMBER LIST BODY */}
              {membersQuery.isLoading ? (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator color={palette.primary} />
                </View>
              ) : (
                <ScrollView
                  className="flex-1"
                  contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 88, gap: 14 }}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* SECTION 1: LEADS & PRODUCERS */}
                  {showOnlineSections && leadsMembers.length > 0 ? (
                    <View className="gap-1.5">
                      <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5">
                        Leads & Roles · {leadsMembers.length}
                      </Text>
                      <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-1.5 gap-0.5">
                        {leadsMembers.map((m) => renderMemberRow(m, false, 'lead'))}
                      </View>
                    </View>
                  ) : null}

                  {/* SECTION 2: ONLINE MEMBERS */}
                  {showOnlineSections && regularOnlineMembers.length > 0 ? (
                    <View className="gap-1.5">
                      <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5">
                        {hasPresence ? 'Online' : 'Members'} · {regularOnlineMembers.length}
                      </Text>
                      <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-1.5 gap-0.5">
                        {regularOnlineMembers.map((m) => renderMemberRow(m, false, 'member'))}
                      </View>
                    </View>
                  ) : null}

                  {/* SECTION 3: BOTS & APPS (2-COL BENTO CARDS) */}
                  {showBotsSection && filteredBots.length > 0 ? (
                    <View className="gap-1.5">
                      <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5">
                        Bots & Apps · {filteredBots.length}
                      </Text>
                      <View className="flex-row flex-wrap justify-between gap-y-2">
                        {filteredBots.map((bot) => {
                          const pres = botPresencesQuery.data?.[bot.botId];
                          const status = pres?.status ?? 'offline';
                          const dotColor =
                            status === 'online'
                              ? shared.storyUnviewed
                              : status === 'idle'
                                ? palette.secondary
                                : status === 'dnd'
                                  ? shared.likeActive
                                  : shared.storyViewed;

                          return (
                            <Pressable
                              key={bot.botId}
                              onPress={() => {
                                if (userContextApps.length > 0) {
                                  setAppsTarget({
                                    commands: userContextApps,
                                    userId: bot.botId,
                                    title: `Apps • ${bot.name}`,
                                  });
                                }
                              }}
                              className="w-[48.5%] rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 justify-between gap-2.5 active:opacity-80"
                            >
                              <View className="flex-row items-center justify-between">
                                <View className="relative">
                                  {bot.avatarUrl ? (
                                    <Avatar uri={bot.avatarUrl} name={bot.name} size="sm" />
                                  ) : (
                                    <View className="w-9 h-9 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container items-center justify-center">
                                      <Bot size={16} color={palette.onSecondaryContainer} />
                                    </View>
                                  )}
                                  <View
                                    style={{ backgroundColor: dotColor }}
                                    className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border border-light-surface-container-low dark:border-dark-surface-container-low"
                                  />
                                </View>
                                <View
                                  style={{ backgroundColor: shared.infoBlue }}
                                  className="px-1.5 py-0.5 rounded-sm"
                                >
                                  <Text
                                    style={{ color: shared.onInfoBlue }}
                                    className="text-[10px] font-mono font-bold"
                                  >
                                    BOT
                                  </Text>
                                </View>
                              </View>
                              <View>
                                <Text
                                  className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                                  numberOfLines={1}
                                >
                                  {bot.name}
                                </Text>
                                <Text
                                  className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                                  numberOfLines={1}
                                >
                                  {pres?.activity || (status === 'online' ? 'Active' : 'Idle')}
                                </Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {/* SECTION 4: COLLAPSIBLE OFFLINE */}
                  {showOfflineSection && hasPresence && offlineMembers.length > 0 ? (
                    <View className="gap-1.5">
                      <Pressable
                        onPress={() => setOfflineCollapsed((c) => !c)}
                        className="flex-row items-center justify-between px-0.5 py-0.5"
                      >
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Offline · {offlineMembers.length}
                        </Text>
                        {offlineCollapsed ? (
                          <ChevronRight size={15} color={palette.onSurfaceVariant} />
                        ) : (
                          <ChevronDown size={15} color={palette.onSurfaceVariant} />
                        )}
                      </Pressable>
                      {!offlineCollapsed ? (
                        <View className="rounded-lg bg-light-surface-container-low/70 dark:bg-dark-surface-container-low/70 p-1.5 gap-0.5">
                          {offlineMembers.map((m) => renderMemberRow(m, true, 'member'))}
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </ScrollView>
              )}

              {/* 4. BOTTOM FIXED FILTER + CLOSE BAR */}
              <View className="absolute bottom-5 left-4 right-4 bg-light-surface-container-high/95 dark:bg-dark-surface-container-high/95 rounded-full px-3.5 py-2 flex-row items-center gap-2 border border-light-outline-variant/40 dark:border-dark-outline-variant/40 shadow-xl">
                <Search size={15} color={palette.onSurfaceVariant} />
                <TextInput
                  value={memberSearch}
                  onChangeText={setMemberSearch}
                  placeholder="Filter members..."
                  placeholderTextColor={palette.onSurfaceVariant}
                  className="flex-1 text-xs text-light-on-surface dark:text-dark-on-surface py-0"
                />
                {memberSearch.trim() ? (
                  <Pressable onPress={() => setMemberSearch('')} className="px-1.5 py-0.5">
                    <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Clear
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setShowMembersDrawer(false)}
                  className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container"
                >
                  <Text className="text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Close
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })()}
      </SlideDrawer>

      {/* Channel Threads List Modal */}
      <Modal
        visible={showThreadsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowThreadsModal(false)}
      >
        <View className="flex-1 justify-end bg-black/55">
          <View className="max-h-[70%] rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Channel Threads
              </Text>
              <Pressable onPress={() => setShowThreadsModal(false)} className="p-1">
                <X size={18} color="#71717a" />
              </Pressable>
            </View>
            {threadsQuery.isLoading ? (
              <ActivityIndicator className="my-8" />
            ) : (
              <FlatList
                data={threadsQuery.data?.threads || []}
                keyExtractor={(t) => t.threadConversationId}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => {
                      setShowThreadsModal(false);
                      setActiveThread(item);
                    }}
                    className="mb-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
                  >
                    <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.title || 'Thread'}
                    </Text>
                    <Text className="mt-1 text-xs text-zinc-500">
                      {item.messageCount} replies
                    </Text>
                  </Pressable>
                )}
                ListEmptyComponent={
                  <Text className="py-8 text-center text-xs text-zinc-500">
                    No threads in #{channel?.name || 'channel'} yet. Long-press a message to start
                    one.
                  </Text>
                }
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Pinned Messages Modal */}
      <Modal
        visible={showPinnedModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPinnedModal(false)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View className="max-h-[70%] rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Pinned Messages
              </Text>
              <Pressable onPress={() => setShowPinnedModal(false)} className="p-1">
                <X size={18} color="#71717a" />
              </Pressable>
            </View>
            {pinnedQuery.isLoading ? (
              <ActivityIndicator className="my-8" />
            ) : (
              <FlatList
                data={pinnedQuery.data?.data || []}
                keyExtractor={(m) => m.id}
                renderItem={({ item }) => (
                  <View className="mb-2.5 flex-row items-start justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                    <View className="flex-1 mr-2">
                      <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        {item.senderProfile?.name || item.senderProfile?.username || 'Member'}
                      </Text>
                      <Text className="mt-1 text-sm text-zinc-900 dark:text-zinc-100">
                        {item.body}
                      </Text>
                    </View>
                    {allowManageMessages && conversationId ? (
                      <Pressable
                        onPress={() => {
                          void chatApi.unpinMessage(conversationId, item.id).then(() => {
                            queryClient.invalidateQueries({
                              queryKey: ['pinned-messages', conversationId],
                            });
                          });
                        }}
                        className="p-1"
                      >
                        <X size={15} color="#71717a" />
                      </Pressable>
                    ) : null}
                  </View>
                )}
                ListEmptyComponent={
                  <Text className="py-8 text-center text-xs text-zinc-500">
                    No pinned messages in #{channel?.name || 'channel'}.
                  </Text>
                }
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Create Channel Modal */}
      <Modal
        visible={showCreateChannel}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateChannel(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Create Channel
              </Text>
              <Pressable onPress={() => setShowCreateChannel(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <View className="flex-row gap-2 mb-3">
              {(['text', 'announcement', 'forum', 'voice'] as SpaceChannelKind[]).map((k) => {
                const selected = newChKind === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setNewChKind(k)}
                    className={`flex-1 rounded-xl border py-2 items-center ${
                      selected
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-semibold capitalize ${
                        selected ? 'text-white dark:text-zinc-900' : 'text-zinc-500'
                      }`}
                    >
                      {k}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={newChName}
              onChangeText={setNewChName}
              placeholder="channel-name"
              placeholderTextColor="#71717a"
              autoCapitalize="none"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
            />
            <TextInput
              value={newChTopic}
              onChangeText={setNewChTopic}
              placeholder="Topic (optional)"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
            />
            <ChannelIconPicker
              icon={newChIcon}
              iconColor={newChIconColor}
              kind={newChKind}
              onChange={({ icon, iconColor }) => {
                setNewChIcon(icon);
                setNewChIconColor(iconColor);
              }}
            />
            <Button
              title={createChannelMutation.isPending ? 'Creating...' : 'Create Channel'}
              disabled={!newChName.trim() || createChannelMutation.isPending}
              onPress={() => createChannelMutation.mutate()}
            />
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Create Category Modal */}
      <Modal
        visible={showCreateCategory}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateCategory(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Create Category
              </Text>
              <Pressable onPress={() => setShowCreateCategory(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>
            <TextInput
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder="Category name"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
            />
            <Button
              title={createCategoryMutation.isPending ? 'Creating...' : 'Create Category'}
              disabled={!newCatName.trim() || createCategoryMutation.isPending}
              onPress={() => createCategoryMutation.mutate()}
            />
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Edit Nickname Modal */}
      <Modal
        visible={showNicknameModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowNicknameModal(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Server Nickname
              </Text>
              <Pressable onPress={() => setShowNicknameModal(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>
            <TextInput
              value={nicknameInput}
              onChangeText={setNicknameInput}
              placeholder="Leave empty to reset"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
            />
            <Button
              title="Save Nickname"
              onPress={() => {
                void spacesApi
                  .updateMyNickname(spaceId!, nicknameInput.trim() || null)
                  .then(() => {
                    queryClient.invalidateQueries({ queryKey: ['space-members', spaceId] });
                    setShowNicknameModal(false);
                    showToast('Nickname updated', undefined, 'success');
                  })
                  .catch((err: Error) => {
                    showToast('Update failed', err.message || 'Could not update.', 'error');
                  });
              }}
            />
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* New Forum Post Modal */}
      <Modal
        visible={showNewForumPost}
        transparent
        animationType="slide"
        onRequestClose={() => setShowNewForumPost(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                New Forum Post
              </Text>
              <Pressable onPress={() => setShowNewForumPost(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>
            <TextInput
              value={forumTitle}
              onChangeText={setForumTitle}
              placeholder="Title"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
            />
            <TextInput
              value={forumBody}
              onChangeText={setForumBody}
              placeholder="Write your post..."
              placeholderTextColor="#71717a"
              multiline
              className="min-h-[96px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-3"
            />
            <TextInput
              value={forumTagsRaw}
              onChangeText={setForumTagsRaw}
              placeholder="Tags (comma-separated, optional)"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
            />
            <Button
              title={createForumPostMutation.isPending ? 'Posting...' : 'Publish Post'}
              disabled={!forumTitle.trim() || !forumBody.trim() || createForumPostMutation.isPending}
              onPress={() => createForumPostMutation.mutate()}
            />
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Custom Sheets & Modals */}
      <ActionSheetModal
        visible={Boolean(activeActionMsg)}
        title="Message actions"
        actions={messageSheetActions}
        onClose={() => setActiveActionMsg(null)}
      />

      <ActionSheetModal
        visible={showMuteSheet}
        title="Mute Space"
        actions={muteSheetActions}
        onClose={() => setShowMuteSheet(false)}
      />

      <ActionSheetModal
        visible={Boolean(modMember)}
        title={
          modMember?.username
            ? `@${modMember.username}`
            : modMember?.nickname || modMember?.name || 'Member'
        }
        actions={[
          ...(modMember
            ? [
                {
                  label: 'View profile',
                  icon: <User size={16} color={palette.onSurfaceVariant} />,
                  onPress: () => {
                    const targetId = modMember.userId;
                    setShowMembersDrawer(false);
                    router.push(`/users/${targetId}`);
                  },
                },
              ]
            : []),
          ...(modMember && userContextApps.length > 0
            ? [
                {
                  label: `Apps (${userContextApps.length})`,
                  icon: <Bot size={16} color={shared.infoBlue} />,
                  onPress: () => {
                    const target = modMember;
                    setAppsTarget({
                      commands: userContextApps,
                      userId: target.userId,
                      title: `Apps • ${target.nickname || target.name || target.username || 'User'}`,
                    });
                  },
                },
              ]
            : []),
          ...(allowKick &&
          modMember &&
          !modMember.isOwner &&
          modMember.userId !== profile?.userId
            ? [
                {
                  label: 'Kick member',
                  destructive: true,
                  onPress: () => {
                    void spacesApi.kickMember(spaceId!, modMember.userId).then(() => {
                      queryClient.invalidateQueries({ queryKey: ['space-members', spaceId] });
                      showToast('Member kicked', undefined, 'success');
                    });
                  },
                },
              ]
            : []),
          ...(allowBan &&
          modMember &&
          !modMember.isOwner &&
          modMember.userId !== profile?.userId
            ? [
                {
                  label: 'Ban member',
                  destructive: true,
                  onPress: () => {
                    void spacesApi.banMember(spaceId!, modMember.userId).then(() => {
                      queryClient.invalidateQueries({ queryKey: ['space-members', spaceId] });
                      queryClient.invalidateQueries({ queryKey: ['space-bans', spaceId] });
                      showToast('Member banned', undefined, 'success');
                    });
                  },
                },
              ]
            : []),
        ]}
        onClose={() => setModMember(null)}
      />

      <ActionSheetModal
        visible={Boolean(appsTarget)}
        title={appsTarget?.title || 'Apps'}
        actions={(appsTarget?.commands || []).map((cmd) => ({
          label: `${cmd.name} (${cmd.botName})`,
          icon: <Bot size={16} color="#6366f1" />,
          onPress: () => {
            if (!conversationId || !appsTarget) return;
            void sendBotInteraction({
              type: cmd.type === 'user_context' ? 'context_user' : 'context_message',
              botId: cmd.botId,
              conversationId,
              messageId: appsTarget.messageId,
              targetMessageId: appsTarget.messageId,
              targetUserId: appsTarget.userId,
              triggerName: cmd.name,
              commandName: cmd.name,
            })
              .then(() => {
                showToast(`Triggered ${cmd.name}`, `Sent to ${cmd.botName}`, 'success');
              })
              .catch((err: Error) => {
                showToast('App action failed', err.message || 'Could not trigger app', 'error');
              });
          },
        }))}
        onClose={() => setAppsTarget(null)}
      />

      <ConfirmModal
        visible={confirmLeaveOpen}
        title="Leave Space?"
        message={`Leave ${detailQuery.data?.space.name || 'this Space'}? You'll need a new invite to rejoin if it's private.`}
        confirmLabel="Leave"
        destructive
        onConfirm={() => {
          if (!profile?.userId) return;
          void spacesApi.kickMember(spaceId!, profile.userId).then(() => {
            queryClient.invalidateQueries({ queryKey: ['spaces', 'mine'] });
            router.replace('/(tabs)/spaces' as never);
          });
        }}
        onClose={() => setConfirmLeaveOpen(false)}
      />

      <ConfirmModal
        visible={showEncryptionInfo}
        title="Channel Encryption"
        message={`Recent messages in #${channel?.name || 'channel'}: ${encryptedCount} of ${messages.length} encrypted. Private Space text channels upgrade automatically when members publish device keys.`}
        confirmLabel="Got it"
        cancelLabel="Close"
        onConfirm={() => undefined}
        onClose={() => setShowEncryptionInfo(false)}
      />

      {detailQuery.data?.space ? (
        <SpaceAdminModal
          visible={showAdminModal}
          space={detailQuery.data.space}
          channels={detailQuery.data.channels || []}
          isOwner={isOwner}
          canManageSpace={allowManageSpace}
          canCreateInvites={allowCreateInvites}
          onClose={() => setShowAdminModal(false)}
          onDeleted={() => router.replace('/(tabs)/spaces' as never)}
        />
      ) : null}

      <ThreadChatModal thread={activeThread} onClose={() => setActiveThread(null)} />

      {/* Edit Channel Modal (Full-Screen Web Parity) */}
      <Modal
        visible={Boolean(editingChannel)}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setEditingChannel(null)}
      >
        <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
          <Screen keyboardAvoiding edges={['top', 'bottom', 'left', 'right']}>
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200/70 dark:border-zinc-900">
              <View className="flex-row items-center gap-3 flex-1 mr-2">
                <Pressable
                  onPress={() => setEditingChannel(null)}
                  className="w-9 h-9 rounded-full items-center justify-center bg-zinc-100 dark:bg-zinc-900"
                >
                  <X size={18} color="#a1a1aa" />
                </Pressable>
                <View className="flex-1">
                  <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Channel Settings
                  </Text>
                  <Text className="text-xs text-zinc-500" numberOfLines={1}>
                    #{editingChannel?.name}
                  </Text>
                </View>
              </View>
              <Pressable
                disabled={!editChName.trim()}
                onPress={() => {
                  if (!editingChannel || !spaceId) return;
                  void spacesApi
                    .editChannel(spaceId, editingChannel.id, {
                      name: editChName.trim(),
                      topic: editChTopic.trim() || null,
                      categoryId: editChCategoryId,
                      icon: editChIcon,
                      iconColor: editChIconColor,
                      ...(editingChannel.kind !== 'voice'
                        ? { slowModeSeconds: editChSlowMode }
                        : {}),
                      permissionOverrides: editChOverrides,
                    })
                    .then(() => {
                      void queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
                      setEditingChannel(null);
                      showToast('Channel updated', undefined, 'success');
                    })
                    .catch((err: Error) => {
                      showToast('Update failed', err.message || 'Permission denied.', 'error');
                    });
                }}
                className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5"
              >
                <Text className="text-xs font-semibold text-white dark:text-zinc-950">Save</Text>
              </Pressable>
            </View>

            <ScrollView
              className="flex-1 px-4 pt-5"
              contentContainerStyle={{ paddingBottom: 40, gap: 18 }}
              keyboardShouldPersistTaps="handled"
            >
              <View>
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Channel Name
                </Text>
                <TextInput
                  value={editChName}
                  onChangeText={setEditChName}
                  placeholder="channel-name"
                  placeholderTextColor="#71717a"
                  className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              <View>
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Topic
                </Text>
                <TextInput
                  value={editChTopic}
                  onChangeText={setEditChTopic}
                  placeholder="Channel topic..."
                  placeholderTextColor="#71717a"
                  className="rounded-xl bg-zinc-100 dark:bg-zinc-900/70 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </View>

              <View>
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Icon &amp; Color
                </Text>
                <ChannelIconPicker
                  icon={editChIcon}
                  iconColor={editChIconColor}
                  kind={editingChannel?.kind || 'text'}
                  onChange={({ icon, iconColor }) => {
                    setEditChIcon(icon);
                    setEditChIconColor(iconColor);
                  }}
                />
              </View>

              {(detailQuery.data?.categories || []).length > 0 ? (
                <View>
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Category
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                    <Pressable
                      onPress={() => setEditChCategoryId(null)}
                      className={`rounded-full px-3.5 py-1.5 ${
                        editChCategoryId === null
                          ? 'bg-zinc-900 dark:bg-zinc-100'
                          : 'bg-zinc-100 dark:bg-zinc-900'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          editChCategoryId === null ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                        }`}
                      >
                        Uncategorized
                      </Text>
                    </Pressable>
                    {(detailQuery.data?.categories || []).map((cat) => {
                      const sel = editChCategoryId === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          onPress={() => setEditChCategoryId(cat.id)}
                          className={`rounded-full px-3.5 py-1.5 ${
                            sel ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              sel ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                            }`}
                          >
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {editingChannel?.kind !== 'voice' ? (
                <View>
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Slowmode
                  </Text>
                  <View className="flex-row rounded-xl bg-zinc-100 dark:bg-zinc-900/70 p-1 gap-1">
                    {[
                      { label: 'Off', sec: 0 },
                      { label: '5s', sec: 5 },
                      { label: '10s', sec: 10 },
                      { label: '30s', sec: 30 },
                      { label: '1m', sec: 60 },
                      { label: '5m', sec: 300 },
                    ].map(({ label, sec }) => {
                      const active = editChSlowMode === sec;
                      return (
                        <Pressable
                          key={sec}
                          onPress={() => setEditChSlowMode(sec)}
                          className={`flex-1 rounded-lg py-2 items-center ${
                            active ? 'bg-zinc-900 dark:bg-zinc-100' : ''
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                            }`}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Role Permission Overrides */}
              {(detailQuery.data?.roles || []).length > 0 ? (
                <View className="gap-3">
                  <Text className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Role Permission Overrides
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                    {(detailQuery.data?.roles || []).map((r) => {
                      const sel = editChRoleId === r.id;
                      return (
                        <Pressable
                          key={r.id}
                          onPress={() => setEditChRoleId(r.id)}
                          className={`rounded-full px-3.5 py-1.5 ${
                            sel ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-100 dark:bg-zinc-900'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              sel ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                            }`}
                          >
                            {r.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {editChRoleId ? (
                    <View className="rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 overflow-hidden">
                      {PERMISSION_GROUPS.flatMap((g) => g.items)
                        .filter((p) =>
                          [
                            'VIEW_CHANNEL',
                            'SEND_MESSAGES',
                            'READ_HISTORY',
                            'MANAGE_MESSAGES',
                            'ATTACH_FILES',
                            'ADD_REACTIONS',
                            'CONNECT',
                            'SPEAK',
                            'VIDEO',
                          ].includes(p.key)
                        )
                        .map((perm, idx, arr) => {
                          const currentOverride =
                            editChOverrides.find(
                              (o) => o.targetType === 'role' && o.targetId === editChRoleId
                            ) || {
                              targetType: 'role' as const,
                              targetId: editChRoleId,
                              allow: '0',
                              deny: '0',
                            };
                          const state = getOverrideState(currentOverride, perm.bit);
                          const updateState = (nextState: 'allow' | 'deny' | 'inherit') => {
                            const updated = setOverrideBit(currentOverride, perm.bit, nextState);
                            setEditChOverrides((prev) => {
                              const filtered = prev.filter(
                                (o) => !(o.targetType === 'role' && o.targetId === editChRoleId)
                              );
                              if (updated.allow === '0' && updated.deny === '0') return filtered;
                              return [...filtered, updated];
                            });
                          };

                          return (
                            <View
                              key={perm.key}
                              className={`flex-row items-center justify-between px-4 py-3 ${
                                idx < arr.length - 1
                                  ? 'border-b border-zinc-200/60 dark:border-zinc-800/70'
                                  : ''
                              }`}
                            >
                              <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex-1 mr-2">
                                {perm.label}
                              </Text>
                              <View className="flex-row rounded-lg bg-zinc-200 dark:bg-zinc-800 p-0.5 gap-0.5">
                                {(['deny', 'inherit', 'allow'] as const).map((mode) => {
                                  const active = state === mode;
                                  return (
                                    <Pressable
                                      key={mode}
                                      onPress={() => updateState(mode)}
                                      className={`px-2.5 py-1 rounded-md ${
                                        active
                                          ? mode === 'allow'
                                            ? 'bg-emerald-600'
                                            : mode === 'deny'
                                              ? 'bg-red-600'
                                              : 'bg-zinc-600'
                                          : ''
                                      }`}
                                    >
                                      <Text
                                        className={`text-[11px] font-bold ${
                                          active ? 'text-white' : 'text-zinc-400'
                                        }`}
                                      >
                                        {mode === 'allow' ? '✓' : mode === 'deny' ? '✕' : '—'}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </View>
                          );
                        })}
                    </View>
                  ) : null}
                </View>
              ) : null}

              <Pressable
                onPress={() => {
                  if (!editingChannel || !spaceId) return;
                  const targetId = editingChannel.id;
                  void spacesApi
                    .deleteChannel(spaceId, targetId)
                    .then(() => {
                      void queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
                      setEditingChannel(null);
                      showToast('Channel deleted', undefined, 'success');
                      if (targetId === channelId) {
                        router.replace(`/spaces/${spaceId}` as never);
                      }
                    })
                    .catch((err: Error) => {
                      showToast('Delete failed', err.message || 'Permission denied.', 'error');
                    });
                }}
                className="flex-row items-center justify-center gap-2 rounded-xl bg-red-500/10 py-3.5"
              >
                <Trash2 size={15} color="#f87171" />
                <Text className="text-sm font-semibold text-red-400">Delete Channel</Text>
              </Pressable>
            </ScrollView>
          </Screen>
        </SafeAreaProvider>
      </Modal>

      {/* Edit Category Modal */}
      <Modal
        visible={Boolean(editingCategory)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingCategory(null)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Edit Category
              </Text>
              <Pressable onPress={() => setEditingCategory(null)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>
            <TextInput
              value={editCatName}
              onChangeText={setEditCatName}
              placeholder="Category name"
              placeholderTextColor="#71717a"
              className="rounded-xl bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <View className="flex-row gap-2.5 pt-1">
              <Button
                className="flex-1"
                title="Save"
                disabled={!editCatName.trim()}
                onPress={() => {
                  if (!editingCategory || !spaceId) return;
                  void spacesApi
                    .editCategory(spaceId, editingCategory.id, { name: editCatName.trim() })
                    .then(() => {
                      void queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
                      setEditingCategory(null);
                      showToast('Category updated', undefined, 'success');
                    })
                    .catch((err: Error) => {
                      showToast('Update failed', err.message || 'Permission denied.', 'error');
                    });
                }}
              />
              <Button
                variant="destructive"
                title="Delete"
                onPress={() => {
                  if (!editingCategory || !spaceId) return;
                  void spacesApi
                    .deleteCategory(spaceId, editingCategory.id)
                    .then(() => {
                      void queryClient.invalidateQueries({ queryKey: ['space', spaceId] });
                      setEditingCategory(null);
                      showToast('Category deleted', undefined, 'success');
                    })
                    .catch((err: Error) => {
                      showToast('Delete failed', err.message || 'Permission denied.', 'error');
                    });
                }}
              />
            </View>
          </View>
        </KeyboardShiftView>
      </Modal>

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
                void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
              } catch (err: unknown) {
                showToast(
                  'Upload failed',
                  err instanceof Error ? err.message : 'Could not upload media',
                  'error'
                );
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

      <StickerPickerModal
        visible={stickerOpen}
        onSelectSticker={(s) => setPendingSticker(s)}
        onClose={() => setStickerOpen(false)}
      />

      <StickerHoldModal
        visible={Boolean(stickerHold)}
        sticker={stickerHold?.sticker ?? null}
        message={stickerHold?.message ?? null}
        canPin={allowManageMessages}
        canDelete={allowManageMessages}
        onReply={(msg) => setReplyTo(msg)}
        onForward={(msg) => setForwardMsg(msg)}
        onToggleReaction={(msg, emoji) => {
          if (!conversationId) return;
          const existing = msg.reactions?.find((r) => r.emoji === emoji);
          const hasReacted = Boolean(existing?.userIds?.includes(profile?.userId || ''));
          const fn = hasReacted ? chatApi.removeReaction : chatApi.addReaction;
          void fn(conversationId, msg.id, emoji)
            .then(() => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }))
            .catch((e: Error) => showToast('Reaction failed', e.message, 'error'));
        }}
        onTogglePin={(msg) => {
          if (!conversationId) return;
          const pinned = Boolean(msg.pinnedAt);
          const fn = pinned
            ? chatApi.unpinMessage(conversationId, msg.id)
            : chatApi.pinMessage(conversationId, msg.id);
          void fn
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
              showToast(pinned ? 'Message unpinned' : 'Message pinned', undefined, 'success');
            })
            .catch((e: Error) => showToast('Pin failed', e.message, 'error'));
        }}
        onDeleteMessage={(msg) => {
          if (!conversationId) return;
          void chatApi
            .deleteMessage(conversationId, msg.id)
            .then(() => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }))
            .catch((e: Error) => showToast('Delete failed', e.message, 'error'));
        }}
        onSendSticker={async (stickerId) => {
          if (!conversationId || sendingSticker) return;
          setSendingSticker(true);
          try {
            await chatApi.sendStickerMessage(conversationId, stickerId, replyTo?.id);
            setPendingSticker(null);
            setReplyTo(null);
            queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
          } catch (err: unknown) {
            showToast(
              'Sticker failed',
              err instanceof Error ? err.message : 'Could not send sticker',
              'error'
            );
          } finally {
            setSendingSticker(false);
          }
        }}
        onReactWithSticker={async (msg, stickerId) => {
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
        }}
        onSharePack={(payload: ShareStickerPackPayload) => {
          setShareTarget({
            kind: 'sticker_pack',
            packId: payload.packId,
            packName: payload.packName,
            shareCode: payload.shareCode,
            stickerCount: payload.stickerCount,
            coverUrl: payload.coverUrl,
          });
        }}
        onClose={() => setStickerHold(null)}
      />

      <ForwardMessageModal message={forwardMsg} onClose={() => setForwardMsg(null)} />

      <EmojiPickerModal
        visible={emojiPickerOpen}
        onSelect={(emoji) => {
          const insertion = `${body && !body.endsWith(' ') ? ' ' : ''}${emoji} `;
          setBody(`${body}${insertion}`);
        }}
        onClose={() => setEmojiPickerOpen(false)}
      />

      {conversationId ? (
        <LocationShareModal
          visible={locationModalOpen}
          conversationId={conversationId}
          initialMode={locationMode}
          onClose={() => setLocationModalOpen(false)}
        />
      ) : null}

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Screen>
  );
}
