import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';
import {
  BadgeCheck,
  BellOff,
  Check,
  Inbox,
  Lock,
  Mail,
  MailOpen,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Users,
  Volume2,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { ActionSheetModal, type CustomSheetAction } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import {
  extractGroupInviteCode,
  formatConversationSnippet,
  sortConversations,
  stripChatMarkdown,
} from '@/lib/chat-markdown';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import { ApiError } from '@/lib/api-client';
import { useProfile } from '@/hooks/useProfile';
import { useConversationDisplay } from '@/hooks/useUser';
import { useAppTheme } from '@/lib/theme';
import { useCallStore } from '@/stores/call-store';
import { useChatPrefsStore } from '@/stores/chat-store';
import type { Conversation, SearchMessageResult, UserFollowItem, UserProfile } from '@/types';

type ChatFilter = 'all' | 'direct' | 'group';

function formatConversationTime(iso: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isToday(d)) return format(d, 'h:mm a');
    if (isYesterday(d)) return 'Yesterday';
    return format(d, 'MMM d');
  } catch {
    return '';
  }
}

function ConversationListRow({
  item,
  isPinned,
  isLocalUnread,
  isTyping,
  onlineUserIds,
  onPress,
  onLongPress,
}: {
  item: Conversation;
  isPinned: boolean;
  isLocalUnread: boolean;
  isTyping: boolean;
  onlineUserIds: Record<string, boolean>;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { palette, shared } = useAppTheme();
  const { isDirect, title, avatarUrl, verified, peerId } = useConversationDisplay(item);
  const timeLabel = formatConversationTime(item.lastMessageAt);
  const snippet = formatConversationSnippet(item);
  const unreadCount = item.unreadCount > 0 ? item.unreadCount : isLocalUnread ? 1 : 0;
  const isOnline = Boolean(isDirect && peerId && onlineUserIds[peerId]);
  const isPending = Boolean(
    item.isPending || item.requestState === 'pending' || item.request_state === 'pending'
  );

  const relationshipQuery = useQuery({
    queryKey: ['relationship', peerId],
    queryFn: () => chatApi.getRelationship(peerId!),
    enabled: Boolean(isDirect && peerId),
    staleTime: 60_000,
  });
  const muteState = relationshipQuery.data?.mute || relationshipQuery.data?.muted;
  const isMuted = Boolean(muteState?.messages || muteState?.calls);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      className="mx-4 mb-2 rounded-lg p-3 bg-light-surface-container-low dark:bg-dark-surface-container-low flex-row items-center justify-between gap-3 active:bg-light-surface-container dark:active:bg-dark-surface-container"
    >
      <View className="relative">
        {item.kind === 'group' ? (
          <View className="w-12 h-12 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
            <Users size={20} color={palette.onSurfaceVariant} />
          </View>
        ) : (
          <Avatar uri={avatarUrl} name={title} size="md" />
        )}
        {isOnline && (
          <View
            style={{ backgroundColor: shared.storyUnviewed }}
            className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-light-surface dark:border-dark-surface"
          />
        )}
      </View>

      <View className="flex-1 min-w-0">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
            <Text
              className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
              numberOfLines={1}
            >
              {title}
            </Text>
            {verified && <BadgeCheck size={14} color={shared.infoBlue} />}
            {isPinned && <Pin size={11} color={palette.onSurfaceVariant} />}
            {isMuted && <BellOff size={11} color={palette.onSurfaceVariant} />}
          </View>
          {Boolean(timeLabel) && (
            <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {timeLabel}
            </Text>
          )}
        </View>

        <View className="flex-row items-center justify-between gap-2 mt-1">
          {isTyping ? (
            <Text
              style={{ color: palette.secondary }}
              className="text-xs font-semibold flex-1"
              numberOfLines={1}
            >
              typing...
            </Text>
          ) : (
            <Text
              className={`text-xs flex-1 ${
                unreadCount > 0
                  ? 'text-light-on-surface dark:text-dark-on-surface font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
              numberOfLines={1}
            >
              {snippet}
            </Text>
          )}

          {isPending ? (
            <View className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
              <Text className="text-[10px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Awaiting response
              </Text>
            </View>
          ) : unreadCount > 0 ? (
            <View
              style={{ backgroundColor: shared.infoBlue }}
              className="min-w-5 h-5 px-1.5 rounded-full items-center justify-center"
            >
              <Text
                style={{ color: shared.onInfoBlue }}
                className="text-[10px] font-mono font-bold"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function ChatTabScreen() {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const {
    pinnedConversationIds,
    locallyUnreadConversationIds,
    onlineUserIds,
    typingByConversation,
    hydrate,
    togglePinConversation,
    toggleLocallyUnreadConversation,
    clearLocallyUnreadConversation,
  } = useChatPrefsStore();

  React.useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const [filter, setFilter] = React.useState<ChatFilter>('all');
  const [search, setSearch] = React.useState('');
  const [newChatOpen, setNewChatOpen] = React.useState(false);
  const [newMode, setNewMode] = React.useState<'dm' | 'group' | 'join'>('dm');
  const [groupName, setGroupName] = React.useState('');
  const [inviteCodeInput, setInviteCodeInput] = React.useState('');
  const [userSearch, setUserSearch] = React.useState('');
  const [selectedPeers, setSelectedPeers] = React.useState<UserFollowItem[]>([]);
  const [creating, setCreating] = React.useState(false);
  const [actionConv, setActionConv] = React.useState<Conversation | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = React.useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = React.useState(false);
  const [globalQuery, setGlobalQuery] = React.useState('');

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
  });

  const followingQuery = useQuery({
    queryKey: ['following', profile?.userId],
    queryFn: () => socialApi.getFollowing(profile!.userId, 100),
    enabled: Boolean(profile?.userId),
    staleTime: 120_000,
  });

  const friendMeta = React.useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl: string | null }>();
    const convs = conversationsQuery.data || [];
    for (const c of convs) {
      if (c.kind === 'direct') {
        const uid = c.peerProfile?.userId || c.peerUserId;
        if (uid) {
          map.set(uid, {
            name: c.peerProfile?.name || c.peerProfile?.username || c.name || 'Friend',
            avatarUrl: c.peerProfile?.avatarUrl ?? null,
          });
        }
      }
    }
    const following = followingQuery.data || [];
    for (const f of following) {
      const uid = f.userId;
      if (uid && !map.has(uid)) {
        map.set(uid, {
          name: f.name || f.username || 'Friend',
          avatarUrl: f.avatarUrl ?? null,
        });
      }
    }
    return map;
  }, [conversationsQuery.data, followingQuery.data]);

  const friendUserIds = React.useMemo(() => Array.from(friendMeta.keys()), [friendMeta]);

  const activeFriendsVcQuery = useQuery({
    queryKey: ['active-friends-vc', friendUserIds.join(',')],
    queryFn: () => spacesApi.getActiveFriendsInVoice(friendUserIds),
    enabled: friendUserIds.length > 0,
    refetchInterval: 15_000,
    staleTime: 8_000,
  });

  const activeInVc = activeFriendsVcQuery.data?.active || [];

  const requestsQuery = useQuery({
    queryKey: ['conversations', 'requests'],
    queryFn: () => chatApi.listRequests(),
  });

  const userSearchQuery = useQuery({
    queryKey: ['chat-user-search', userSearch],
    queryFn: () => socialApi.searchUsers(userSearch, 15),
    enabled: newChatOpen && newMode !== 'join' && userSearch.trim().length > 0,
  });

  const globalSearchQuery = useQuery({
    queryKey: ['global-chat-search', globalQuery],
    queryFn: () => chatApi.searchMessages(globalQuery, undefined, 25),
    enabled: globalSearchOpen && globalQuery.trim().length > 0,
  });

  const listData = React.useMemo(() => {
    let source: Conversation[] = conversationsQuery.data || [];

    if (filter === 'direct') {
      source = source.filter((c) => c.kind === 'direct');
    } else if (filter === 'group') {
      source = source.filter((c) => c.kind === 'group');
    }

    source = sortConversations(source, pinnedConversationIds, locallyUnreadConversationIds);

    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter((c) => {
      const cachedPeer = c.peerUserId
        ? queryClient.getQueryData<UserProfile>(['user-by-id', c.peerUserId])
        : undefined;
      const name = (c.name || '').toLowerCase();
      const peer = (
        cachedPeer?.name ||
        cachedPeer?.username ||
        c.peerProfile?.name ||
        c.peerProfile?.username ||
        ''
      ).toLowerCase();
      const snippet = (c.lastMessage?.body || '').toLowerCase();
      return name.includes(q) || peer.includes(q) || snippet.includes(q);
    });
  }, [
    filter,
    search,
    conversationsQuery.data,
    pinnedConversationIds,
    locallyUnreadConversationIds,
    queryClient,
  ]);

  const openConversation = (convId: string) => {
    clearLocallyUnreadConversation(convId);
    router.push(`/chat/${convId}` as never);
  };

  const handleStartDm = async (peer: UserFollowItem) => {
    setCreating(true);
    try {
      const res = await chatApi.createDirect(peer.userId);
      setNewChatOpen(false);
      setUserSearch('');
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (res.requestState === 'pending') {
        showToast('Message request sent', 'Awaiting acceptance from recipient.');
      }
      if (res.conversationId) openConversation(res.conversationId);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 403 && apiErr?.code === 'dm_not_allowed') {
        showToast(
          'Cannot start conversation',
          'This user only accepts messages from people they follow.',
          'error'
        );
      } else {
        showToast(
          'Could not start chat',
          err instanceof Error ? err.message : 'Please try again.',
          'error'
        );
      }
    } finally {
      setCreating(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selectedPeers.length === 0) return;
    setCreating(true);
    try {
      const res = await chatApi.createGroup(
        groupName.trim(),
        selectedPeers.map((p) => p.userId)
      );
      setNewChatOpen(false);
      setGroupName('');
      setSelectedPeers([]);
      setUserSearch('');
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (res.conversationId) openConversation(res.conversationId);
    } catch (err: unknown) {
      showToast(
        'Could not create group',
        err instanceof Error ? err.message : 'Please try again.',
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByInvite = async () => {
    const code = extractGroupInviteCode(inviteCodeInput);
    if (!code) return;
    setCreating(true);
    try {
      const joined = await chatApi.joinConversation(code);
      setNewChatOpen(false);
      setInviteCodeInput('');
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast('Joined group', joined.name || 'Conversation added to your inbox.', 'success');
      if (joined?.id) openConversation(joined.id);
    } catch (err: unknown) {
      showToast(
        'Invalid or expired invite',
        err instanceof Error ? err.message : 'Could not join group.',
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  const convSheetActions = React.useMemo<CustomSheetAction[]>(() => {
    if (!actionConv) return [];
    const pinned = pinnedConversationIds.includes(actionConv.id);
    const markedUnread =
      actionConv.unreadCount > 0 || locallyUnreadConversationIds.includes(actionConv.id);
    const out: CustomSheetAction[] = [
      {
        label: pinned ? 'Unpin chat' : 'Pin chat',
        icon: <Pin size={16} color="#71717a" />,
        onPress: () => {
          const next = togglePinConversation(actionConv.id);
          showToast(next ? 'Conversation pinned' : 'Conversation unpinned');
        },
      },
      {
        label: markedUnread ? 'Mark as read' : 'Mark as unread',
        icon: markedUnread ? (
          <MailOpen size={16} color="#71717a" />
        ) : (
          <Mail size={16} color="#71717a" />
        ),
        onPress: () => {
          const next = toggleLocallyUnreadConversation(actionConv.id);
          showToast(next ? 'Marked as unread' : 'Marked as read');
        },
      },
    ];
    if (actionConv.kind === 'direct' && actionConv.peerUserId) {
      const peerId = actionConv.peerUserId;
      out.push({
        label: 'Mute notifications',
        icon: <BellOff size={16} color="#71717a" />,
        onPress: () => {
          chatApi
            .muteUser(peerId, { messages: true, calls: false })
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['relationship', peerId] });
              showToast('Notifications muted');
            })
            .catch((e: Error) => showToast('Mute failed', e.message, 'error'));
        },
      });
    }
    return out;
  }, [
    actionConv,
    locallyUnreadConversationIds,
    pinnedConversationIds,
    queryClient,
    showToast,
    toggleLocallyUnreadConversation,
    togglePinConversation,
  ]);

  const requestsCount = requestsQuery.data?.length ?? 0;

  return (
    <Screen edges={['top', 'left', 'right']} className="bg-light-surface dark:bg-dark-surface">
      {/* Top Header */}
      <View className="px-4 pt-2 pb-2 bg-light-surface dark:bg-dark-surface flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-light-on-surface dark:text-dark-on-surface">
          Messages
        </Text>
        <View className="flex-row items-center gap-0.5 bg-light-surface-container dark:bg-dark-surface-container rounded-full p-1">
          <Pressable
            onPress={() => setGlobalSearchOpen(true)}
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
            accessibilityLabel="Search messages"
          >
            <Search size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setHeaderMenuOpen(true)}
            className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
            accessibilityLabel="Chat options"
          >
            <MoreHorizontal size={18} color={palette.onSurfaceVariant} />
          </Pressable>
          <Pressable
            onPress={() => setNewChatOpen(true)}
            className="w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary items-center justify-center active:opacity-80"
            accessibilityLabel="New conversation"
          >
            <Plus size={18} color={palette.onPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Search + 3-Way Segmented Switch + Message Requests Banner */}
      <View className="px-4 pt-1 pb-3 bg-light-surface dark:bg-dark-surface gap-3">
        <View className="flex-row items-center gap-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container px-3.5 py-2">
          <Search size={16} color={palette.onSurfaceVariant} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search conversations..."
            placeholderTextColor={palette.onSurfaceVariant}
            className="flex-1 text-sm text-light-on-surface dark:text-dark-on-surface py-0"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <X size={15} color={palette.onSurfaceVariant} />
            </Pressable>
          )}
        </View>

        <View className="flex-row p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container gap-1">
          {([
            { key: 'all', label: 'All' },
            { key: 'direct', label: 'Direct' },
            { key: 'group', label: 'Groups' },
          ] as const).map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                className={`flex-1 py-1.5 rounded-full items-center ${
                  active ? 'bg-light-primary dark:bg-dark-primary' : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {requestsCount > 0 && (
          <Pressable
            onPress={() => router.push('/chat/requests' as never)}
            style={{ backgroundColor: shared.infoBlue }}
            className="flex-row items-center justify-between rounded-lg px-4 py-3 active:opacity-90"
          >
            <View className="flex-row items-center gap-2.5">
              <Inbox size={18} color={shared.onInfoBlue} />
              <Text
                style={{ color: shared.onInfoBlue }}
                className="text-sm font-semibold"
              >
                Message Requests
              </Text>
            </View>
            <View className="px-2.5 py-0.5 rounded-full bg-black/25">
              <Text
                style={{ color: shared.onInfoBlue }}
                className="text-xs font-mono font-bold"
              >
                {requestsCount}
              </Text>
            </View>
          </Pressable>
        )}
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingTop: 2, paddingBottom: 100 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        windowSize={7}
        maxToRenderPerBatch={8}
        refreshControl={
          <RefreshControl
            refreshing={conversationsQuery.isRefetching || requestsQuery.isRefetching}
            onRefresh={() => {
              conversationsQuery.refetch();
              requestsQuery.refetch();
              void activeFriendsVcQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          activeInVc.length > 0 && !search.trim() ? (
            <View className="pt-1 pb-3">
              <View className="flex-row items-center gap-1.5 px-4 mb-2">
                <View className="w-2 h-2 rounded-full bg-emerald-500" />
                <Text className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Active in VC · {activeInVc.length}
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
              >
                {activeInVc.map((entry) => {
                  const meta = friendMeta.get(entry.userId);
                  const displayName = meta?.name || 'Friend';
                  const others = entry.others || [];
                  const otherNames = others
                    .map((o) => o.name || o.username)
                    .filter(Boolean);
                  const locationText = entry.canJoin
                    ? `${entry.spaceName || 'Space'} · #${entry.channelName || 'Voice'}`
                    : 'In a voice channel';
                  const withText =
                    otherNames.length > 0
                      ? `with ${otherNames.slice(0, 2).join(', ')}${otherNames.length > 2 ? ` +${otherNames.length - 2}` : ''}`
                      : null;
                  return (
                    <View
                      key={entry.userId}
                      className="rounded-2xl bg-[#1a1a1c] border border-emerald-500/25 px-3 py-2.5 flex-row items-center gap-2.5"
                      style={{ minWidth: 215, maxWidth: 280 }}
                    >
                      <Pressable
                        onPress={() => router.push(`/users/${entry.userId}` as never)}
                        className="relative"
                      >
                        <View className="rounded-full p-0.5 border-2 border-emerald-500">
                          <Avatar uri={meta?.avatarUrl} name={displayName} size="sm" />
                        </View>
                        <View className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 items-center justify-center border border-[#1a1a1c]">
                          <Volume2 size={9} color="#09090b" />
                        </View>
                      </Pressable>
                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          className="text-xs font-semibold text-white"
                        >
                          {displayName}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-[11px] text-emerald-400/90 mt-0.5"
                        >
                          {locationText}
                        </Text>
                        {withText && (
                          <View className="flex-row items-center gap-1.5 mt-1">
                            <View className="flex-row items-center">
                              {others.slice(0, 3).map((o, idx) => (
                                <View
                                  key={o.userId}
                                  style={{ marginLeft: idx === 0 ? 0 : -6 }}
                                  className="rounded-full border border-[#1a1a1c]"
                                >
                                  <Avatar
                                    uri={o.avatarUrl}
                                    name={o.name || o.username}
                                    size="xs"
                                  />
                                </View>
                              ))}
                            </View>
                            <Text numberOfLines={1} className="text-[10px] text-zinc-400 flex-1">
                              {withText}
                            </Text>
                          </View>
                        )}
                      </View>
                      {entry.canJoin && entry.spaceId && entry.channelId ? (
                        <Pressable
                          onPress={() => {
                            void useCallStore.getState().joinSpaceVoice({
                              spaceId: entry.spaceId!,
                              spaceName: entry.spaceName || 'Space',
                              channelId: entry.channelId!,
                              channelName: entry.channelName || 'Voice',
                            });
                          }}
                          className="rounded-full bg-emerald-500 px-3 py-1 active:opacity-80"
                        >
                          <Text className="text-[11px] font-bold text-zinc-950">Join</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          conversationsQuery.isLoading ? (
            <CardListSkeleton count={6} />
          ) : (
            <View className="py-16 px-6 items-center gap-3">
              <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                {search.trim() ? 'No matching conversations' : 'No conversations yet'}
              </Text>
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                {search.trim()
                  ? 'Try a different name or keyword.'
                  : 'No conversations yet — start a chat or create a group.'}
              </Text>
              {!search.trim() && (
                <Button
                  title="Start a Chat"
                  size="sm"
                  onPress={() => setNewChatOpen(true)}
                />
              )}
            </View>
          )
        }
        renderItem={({ item }) => (
          <ConversationListRow
            item={item}
            isPinned={pinnedConversationIds.includes(item.id)}
            isLocalUnread={locallyUnreadConversationIds.includes(item.id)}
            isTyping={Object.keys(typingByConversation[item.id] || {}).length > 0}
            onlineUserIds={onlineUserIds}
            onPress={() => openConversation(item.id)}
            onLongPress={() => setActionConv(item)}
          />
        )}
      />

      {/* New Chat / Group / Join Modal */}
      <Modal
        visible={newChatOpen}
        animationType="slide"
        onRequestClose={() => setNewChatOpen(false)}
      >
        <KeyboardShiftView mode="modal" className="bg-light-surface dark:bg-dark-surface">
          <View className="pt-12 pb-3 px-4 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 bg-light-surface dark:bg-dark-surface flex-row items-center justify-between">
            <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
              New conversation
            </Text>
            <Pressable
              onPress={() => setNewChatOpen(false)}
              className="w-8 h-8 rounded-full items-center justify-center"
            >
              <X size={19} color={palette.onSurfaceVariant} />
            </Pressable>
          </View>

          <View className="p-4 gap-3 flex-1">
            <View className="flex-row p-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low gap-1">
              {([
                { key: 'dm', label: 'Direct' },
                { key: 'group', label: 'New Group' },
                { key: 'join', label: 'Join Invite' },
              ] as const).map((m) => (
                <Pressable
                  key={m.key}
                  onPress={() => setNewMode(m.key)}
                  className={`flex-1 py-1.5 rounded-full items-center ${
                    newMode === m.key
                      ? 'bg-light-primary dark:bg-dark-primary'
                      : ''
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      newMode === m.key
                        ? 'text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {newMode === 'join' ? (
              <View className="gap-3 pt-2">
                <Text className="text-xs text-zinc-500">
                  Paste a group invite link or code to join immediately.
                </Text>
                <Input
                  placeholder="Invite link or code..."
                  value={inviteCodeInput}
                  onChangeText={setInviteCodeInput}
                  autoCapitalize="none"
                />
                <Button
                  title="Join Group"
                  disabled={!inviteCodeInput.trim()}
                  loading={creating}
                  onPress={() => void handleJoinByInvite()}
                />
              </View>
            ) : (
              <>
                {newMode === 'group' && (
                  <Input
                    placeholder="Group name..."
                    value={groupName}
                    onChangeText={setGroupName}
                  />
                )}

                <Input
                  placeholder="Search users by name or @username..."
                  value={userSearch}
                  onChangeText={setUserSearch}
                  autoCapitalize="none"
                />

                <FlatList
                  data={(userSearchQuery.data || []).filter((u) => u.userId !== profile?.userId)}
                  keyExtractor={(u) => u.userId}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  renderItem={({ item }) => {
                    const isSelected = selectedPeers.some((p) => p.userId === item.userId);
                    return (
                      <Pressable
                        disabled={creating}
                        onPress={() => {
                          if (newMode === 'dm') {
                            void handleStartDm(item);
                          } else {
                            setSelectedPeers((prev) =>
                              isSelected
                                ? prev.filter((p) => p.userId !== item.userId)
                                : [...prev, item]
                            );
                          }
                        }}
                        className="flex-row items-center justify-between py-2.5 border-b border-zinc-200 dark:border-zinc-800"
                      >
                        <View className="flex-row items-center gap-3">
                          <Avatar uri={item.avatarUrl} name={item.name || item.username} size="md" />
                          <View>
                            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {item.name || item.username}
                            </Text>
                            <Text className="text-xs text-zinc-500">@{item.username}</Text>
                          </View>
                        </View>
                        {newMode === 'group' && isSelected && <Check size={18} color="#10b981" />}
                      </Pressable>
                    );
                  }}
                />

                {newMode === 'group' && (
                  <Button
                    title={`Create Group (${selectedPeers.length})`}
                    disabled={!groupName.trim() || selectedPeers.length === 0}
                    loading={creating}
                    onPress={() => void handleCreateGroup()}
                  />
                )}
              </>
            )}
          </View>
        </KeyboardShiftView>
      </Modal>

      {/* Global Message Search Modal */}
      <Modal
        visible={globalSearchOpen}
        animationType="slide"
        onRequestClose={() => setGlobalSearchOpen(false)}
      >
        <KeyboardShiftView mode="modal" className="bg-zinc-50 dark:bg-zinc-950">
          <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center gap-2">
            <View className="flex-1 flex-row items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
              <Search size={15} color="#71717a" />
              <TextInput
                value={globalQuery}
                onChangeText={setGlobalQuery}
                placeholder="Search across all messages..."
                placeholderTextColor="#71717a"
                autoFocus
                className="flex-1 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </View>
            <Pressable onPress={() => setGlobalSearchOpen(false)} className="p-1.5">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          {globalSearchQuery.isFetching ? (
            <View className="py-12 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <FlatList
              data={globalSearchQuery.data || []}
              keyExtractor={(r: SearchMessageResult) => `${r.conversationId}-${r.id}`}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              ListEmptyComponent={
                <View className="py-16 px-6 items-center">
                  <Text className="text-xs text-zinc-500 text-center">
                    {globalQuery.trim()
                      ? 'No matching messages found.'
                      : 'Enter keywords to search your message history.'}
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setGlobalSearchOpen(false);
                    router.push(
                      `/chat/${item.conversationId}?messageId=${item.id}` as never
                    );
                  }}
                  className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
                >
                  <Text className="text-sm text-zinc-900 dark:text-zinc-100" numberOfLines={2}>
                    {stripChatMarkdown(item.body)}
                  </Text>
                  <Text className="text-[11px] text-zinc-500 mt-1">
                    {item.createdAt
                      ? formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true })
                      : ''}
                  </Text>
                </Pressable>
              )}
            />
          )}
        </KeyboardShiftView>
      </Modal>

      <ActionSheetModal
        visible={headerMenuOpen}
        title="Messages Menu"
        actions={[
          { label: 'Voice & Video Calls', onPress: () => router.push('/calls' as never) },
          { label: 'Mentions', onPress: () => router.push('/chat/mentions' as never) },
          { label: 'Starred Messages', onPress: () => router.push('/chat/starred' as never) },
        ]}
        onClose={() => setHeaderMenuOpen(false)}
      />

      <ActionSheetModal
        visible={Boolean(actionConv)}
        title={
          actionConv?.kind === 'group'
            ? actionConv.name || 'Group Chat'
            : actionConv?.peerProfile?.name || actionConv?.peerProfile?.username || 'Chat'
        }
        actions={convSheetActions}
        onClose={() => setActionConv(null)}
      />
    </Screen>
  );
}
