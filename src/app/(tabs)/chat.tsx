import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNowStrict, isToday, isYesterday } from 'date-fns';
import {
  AtSign,
  BadgeCheck,
  BellOff,
  Check,
  Inbox,
  Lock,
  Mail,
  MailOpen,
  Phone,
  Pin,
  Plus,
  Search,
  Star,
  Users,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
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
import { ApiError } from '@/lib/api-client';
import { useProfile } from '@/hooks/useProfile';
import { useConversationDisplay } from '@/hooks/useUser';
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
      className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 active:bg-zinc-100 dark:active:bg-zinc-900"
    >
      <View className="relative">
        {item.kind === 'group' ? (
          <View className="w-12 h-12 rounded-full bg-zinc-200 dark:bg-zinc-800 items-center justify-center">
            <Users size={20} color="#71717a" />
          </View>
        ) : (
          <Avatar uri={avatarUrl} name={title} size="md" />
        )}
        {isOnline && (
          <View className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-950" />
        )}
      </View>

      <View className="flex-1 min-w-0">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
            <Text
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
              numberOfLines={1}
            >
              {title}
            </Text>
            {verified && <BadgeCheck size={13} color="#3b82f6" />}
            {isPinned && <Pin size={11} color="#71717a" />}
            {isMuted && <BellOff size={11} color="#71717a" />}
            {item.lastMessage?.encrypted && <Lock size={11} color="#10b981" />}
          </View>
          {Boolean(timeLabel) && (
            <Text className="text-[11px] text-zinc-500">{timeLabel}</Text>
          )}
        </View>

        <View className="flex-row items-center justify-between gap-2 mt-0.5">
          {isTyping ? (
            <Text className="text-xs font-medium text-emerald-500 flex-1" numberOfLines={1}>
              typing...
            </Text>
          ) : (
            <Text
              className={`text-xs flex-1 ${
                unreadCount > 0
                  ? 'text-zinc-900 dark:text-zinc-100 font-semibold'
                  : 'text-zinc-500'
              }`}
              numberOfLines={1}
            >
              {snippet}
            </Text>
          )}

          {isPending ? (
            <View className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
              <Text className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
                Awaiting response
              </Text>
            </View>
          ) : unreadCount > 0 ? (
            <View className="min-w-5 h-5 px-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
              <Text className="text-[10px] font-bold text-white dark:text-zinc-950">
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
  const [globalSearchOpen, setGlobalSearchOpen] = React.useState(false);
  const [globalQuery, setGlobalQuery] = React.useState('');

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
  });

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
    <Screen edges={['top', 'left', 'right']}>
      {/* Header matching Web ConversationList */}
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          Messages
        </Text>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/calls' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Call history"
          >
            <Phone size={16} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/chat/mentions' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Mentions"
          >
            <AtSign size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => router.push('/chat/starred' as never)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Starred messages"
          >
            <Star size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setGlobalSearchOpen(true)}
            className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
            accessibilityLabel="Search messages"
          >
            <Search size={17} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setNewChatOpen(true)}
            className="w-9 h-9 rounded-full bg-zinc-900 dark:bg-zinc-100 items-center justify-center"
            accessibilityLabel="New conversation"
          >
            <Plus size={18} color="#10b981" />
          </Pressable>
        </View>
      </View>

      {/* Search + Web-style 3-tab Segmented Switch + Message Requests Banner */}
      <View className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 gap-2.5">
        <View className="flex-row items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 px-3 py-2">
          <Search size={16} color="#71717a" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search conversations..."
            placeholderTextColor="#71717a"
            className="flex-1 text-sm text-zinc-900 dark:text-zinc-100"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <X size={15} color="#71717a" />
            </Pressable>
          )}
        </View>

        <View className="flex-row p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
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
                className={`flex-1 py-1.5 rounded-lg items-center ${
                  active ? 'bg-white dark:bg-zinc-950' : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500'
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
            className="flex-row items-center justify-between rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2"
          >
            <View className="flex-row items-center gap-2">
              <Inbox size={15} color="#3b82f6" />
              <Text className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                Message requests
              </Text>
            </View>
            <View className="px-2 py-0.5 rounded-full bg-blue-500">
              <Text className="text-[11px] font-bold text-white">{requestsCount}</Text>
            </View>
          </Pressable>
        )}
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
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
            }}
          />
        }
        ListEmptyComponent={
          conversationsQuery.isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="small" color="#71717a" />
            </View>
          ) : (
            <View className="py-16 px-6 items-center gap-3">
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {search.trim() ? 'No matching conversations' : 'No conversations yet'}
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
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
        <KeyboardShiftView mode="modal" className="bg-zinc-50 dark:bg-zinc-950">
          <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              New Conversation
            </Text>
            <Pressable onPress={() => setNewChatOpen(false)} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="p-4 gap-3 flex-1">
            <View className="flex-row gap-2">
              {([
                { key: 'dm', label: 'Direct' },
                { key: 'group', label: 'New Group' },
                { key: 'join', label: 'Join Invite' },
              ] as const).map((m) => (
                <Pressable
                  key={m.key}
                  onPress={() => setNewMode(m.key)}
                  className={`flex-1 py-2 rounded-xl border items-center ${
                    newMode === m.key
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-300 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      newMode === m.key
                        ? 'text-white dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400'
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
