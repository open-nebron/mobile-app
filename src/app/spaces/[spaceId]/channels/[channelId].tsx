import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Crown,
  Hash,
  Info,
  Lock,
  Megaphone,
  Menu,
  Pin,
  Send,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { chatApi } from '@/lib/chat-api';
import { groupChannelsByCategory, spacesApi } from '@/lib/spaces-api';
import { useProfile } from '@/hooks/useProfile';
import { getWsClient } from '@/hooks/useWs';
import type { ChatMessage, SpaceChannel, SpaceMember } from '@/types';

const REACTION_CHOICES = ['👍', '❤️', '😂', '🔥'];

function isGroupedMessage(curr: ChatMessage, prev?: ChatMessage): boolean {
  if (!prev) return false;
  if (curr.kind === 'system' || prev.kind === 'system') return false;
  if (curr.kind?.startsWith('system') || prev.kind?.startsWith('system')) return false;
  if (curr.senderId !== prev.senderId) return false;
  const diff = new Date(curr.createdAt).getTime() - new Date(prev.createdAt).getTime();
  return diff >= 0 && diff < 5 * 60 * 1000;
}

export default function SpaceChannelScreen() {
  const { spaceId, channelId } = useLocalSearchParams<{ spaceId: string; channelId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile } = useProfile();

  const [body, setBody] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = React.useState<ChatMessage | null>(null);
  const [showChannelsDrawer, setShowChannelsDrawer] = React.useState(false);
  const [showMembersDrawer, setShowMembersDrawer] = React.useState(false);
  const [showPinnedModal, setShowPinnedModal] = React.useState(false);
  const [showEncryptionInfo, setShowEncryptionInfo] = React.useState(false);
  const [activeActionMsg, setActiveActionMsg] = React.useState<ChatMessage | null>(null);

  const detailQuery = useQuery({
    queryKey: ['space', spaceId],
    queryFn: () => spacesApi.getSpaceDetail(spaceId!),
    enabled: Boolean(spaceId),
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

  const channel: SpaceChannel | undefined = React.useMemo(
    () => (detailQuery.data?.channels || []).find((c) => c.id === channelId),
    [detailQuery.data?.channels, channelId]
  );

  const conversationId = channel?.conversationId || null;

  const messagesQuery = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId!, { limit: 60 }),
    enabled: Boolean(conversationId),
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

  const messages = React.useMemo(() => {
    const raw = messagesQuery.data?.data || [];
    return [...raw].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [messagesQuery.data]);

  React.useEffect(() => {
    if (!conversationId) return;
    const ws = getWsClient();
    ws.subscribeChannel(conversationId);
    const lastId = messages[messages.length - 1]?.id;
    if (lastId) {
      chatApi.markRead(conversationId, lastId).catch(() => undefined);
    }
  }, [conversationId, messages.length]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!conversationId) throw new Error('Channel has no conversation attached.');
      const trimmed = body.trim();
      if (!trimmed) return;
      if (editingMsg) {
        await chatApi.editMessage(conversationId, editingMsg.id, trimmed);
      } else {
        await chatApi.sendMessageHttp(conversationId, trimmed, {
          clientId: `mob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          replyToId: replyTo?.id,
        });
      }
    },
    onSuccess: () => {
      setBody('');
      setReplyTo(null);
      setEditingMsg(null);
      if (conversationId) {
        queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      }
    },
    onError: (err: Error) => {
      showToast('Message failed', err.message || 'Could not send message.', 'error');
    },
  });

  const inviteMutation = useMutation({
    mutationFn: () => spacesApi.createInvite(spaceId!),
    onSuccess: async (invite) => {
      try {
        await Share.share({
          message: `Join ${detailQuery.data?.space.name || 'this Space'} on Nebron with invite code: ${invite.code}`,
        });
      } catch {
        showToast('Invite Created', `Share code: ${invite.code}`, 'success');
      }
    },
    onError: (err: Error) => {
      showToast('Could not create invite', err.message || 'Permission denied.', 'error');
    },
  });

  const handleSelectChannel = (ch: SpaceChannel) => {
    setShowChannelsDrawer(false);
    if (ch.kind === 'voice') {
      showToast('Voice Channel', `#${ch.name} voice rooms use WebRTC on desktop web.`);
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

  const hasPresence = React.useMemo(
    () => members.some((m) => typeof m.online === 'boolean'),
    [members]
  );
  const onlineMembers = React.useMemo(
    () => (hasPresence ? members.filter((m) => m.online) : members),
    [hasPresence, members]
  );
  const offlineMembers = React.useMemo(
    () => (hasPresence ? members.filter((m) => !m.online) : []),
    [hasPresence, members]
  );

  const encryptedCount = messages.filter((m) => m.encryptionStatus === 'encrypted' || m.encrypted).length;

  const renderChannelRow = (ch: SpaceChannel) => {
    const active = ch.id === channelId;
    const unread = unreadByChannelId.get(ch.id) || 0;
    const Icon = ch.kind === 'voice' ? Volume2 : ch.kind === 'announcement' ? Megaphone : Hash;
    return (
      <Pressable
        key={ch.id}
        onPress={() => handleSelectChannel(ch)}
        className={`mx-2 mb-0.5 flex-row items-center justify-between rounded-lg px-2.5 py-2 ${
          active ? 'bg-zinc-800' : 'active:bg-zinc-900'
        }`}
      >
        <View className="flex-row items-center gap-2 flex-1">
          <Icon size={16} color={active ? '#f4f4f5' : '#71717a'} />
          <Text
            className={`text-sm ${
              active ? 'font-semibold text-white' : unread > 0 ? 'font-semibold text-zinc-200' : 'text-zinc-400'
            }`}
            numberOfLines={1}
          >
            {ch.name}
          </Text>
        </View>
        {unread > 0 ? (
          <View className="rounded-full bg-red-500 px-1.5 py-0.5">
            <Text className="text-[10px] font-bold text-white">{unread}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  const renderMemberRow = (member: SpaceMember, offline = false) => {
    const displayName = member.nickname || member.name || member.username || 'Member';
    const roleColor = member.topRole?.color || undefined;
    return (
      <Pressable
        key={member.userId}
        onPress={() => {
          setShowMembersDrawer(false);
          router.push(`/users/${member.userId}`);
        }}
        className={`flex-row items-center gap-3 px-4 py-2 ${offline ? 'opacity-55' : ''}`}
      >
        <View className="relative">
          <Avatar uri={member.avatarUrl || null} name={displayName} size="sm" />
          {typeof member.online === 'boolean' ? (
            <View
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-zinc-950 ${
                member.online ? 'bg-emerald-500' : 'bg-zinc-500'
              }`}
            />
          ) : null}
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="text-sm font-medium text-zinc-100 shrink"
              style={roleColor ? { color: roleColor } : undefined}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {member.isOwner ? <Crown size={12} color="#f59e0b" /> : null}
          </View>
          {member.topRole?.name ? (
            <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
              {member.topRole.name}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const prev = index > 0 ? messages[index - 1] : undefined;
    const isSystem = item.kind === 'system' || item.kind?.startsWith('system');

    if (isSystem) {
      return (
        <View className="my-2 px-4 flex-row items-center gap-2">
          <Info size={13} color="#71717a" />
          <Text className="text-xs text-zinc-500 flex-1">
            {item.body}{' '}
            <Text className="text-[10px] text-zinc-600">
              {format(new Date(item.createdAt), 'HH:mm')}
            </Text>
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
      member?.username ||
      'Member';
    const avatarUri = item.senderProfile?.avatarUrl ?? member?.avatarUrl ?? null;
    const roleColor = member?.topRole?.color || undefined;

    return (
      <Pressable
        onLongPress={() => !item.deleted && setActiveActionMsg(item)}
        className={`px-4 ${grouped ? 'mt-[2px]' : 'mt-4'} active:bg-zinc-200/40 dark:active:bg-zinc-800/40`}
      >
        {item.replyTo ? (
          <View className="ml-[52px] mb-1 border-l-2 border-zinc-400 dark:border-zinc-600 pl-2">
            <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
              Replying to: {item.replyTo.deleted ? 'Message deleted' : item.replyTo.body}
            </Text>
          </View>
        ) : null}

        {grouped ? (
          <View className="pl-[52px]">
            <Text
              className={`text-[14px] leading-5 ${
                item.deleted
                  ? 'italic text-zinc-500'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {item.deleted ? 'Message deleted' : item.body}
              {item.editedAt && !item.deleted ? (
                <Text className="text-[10px] text-zinc-500"> (edited)</Text>
              ) : null}
            </Text>
          </View>
        ) : (
          <View className="flex-row items-start">
            <Pressable
              onPress={() => router.push(`/users/${item.senderId}`)}
              className="mr-3 mt-0.5"
            >
              <Avatar uri={avatarUri} name={authorName} size="md" />
            </Pressable>
            <View className="flex-1">
              <View className="flex-row items-baseline gap-2">
                <Text
                  className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                  style={roleColor ? { color: roleColor } : undefined}
                >
                  {authorName}
                </Text>
                <Text className="text-[11px] text-zinc-500">
                  {format(new Date(item.createdAt), 'HH:mm')}
                </Text>
              </View>
              <Text
                className={`mt-0.5 text-[14px] leading-5 ${
                  item.deleted
                    ? 'italic text-zinc-500'
                    : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {item.deleted ? 'Message deleted' : item.body}
                {item.editedAt && !item.deleted ? (
                  <Text className="text-[10px] text-zinc-500"> (edited)</Text>
                ) : null}
              </Text>
            </View>
          </View>
        )}

        {item.reactions && item.reactions.length > 0 ? (
          <View className="ml-[52px] mt-1 flex-row flex-wrap gap-1.5">
            {item.reactions.map((rx) => (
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
                className="flex-row items-center gap-1 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5"
              >
                <Text className="text-xs">{rx.emoji}</Text>
                <Text className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  {rx.count}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Pressable>
    );
  };

  const welcomeHeader = (
    <View className="px-4 pt-6 pb-4 mb-2 border-b border-zinc-200 dark:border-zinc-800">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-zinc-200 dark:bg-zinc-800 mb-3">
        <Hash size={28} color="#71717a" />
      </View>
      <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
        Welcome to #{channel?.name || 'channel'}!
      </Text>
      <Text className="mt-1 text-xs text-zinc-500">
        {channel?.topic || `This is the start of the #${channel?.name || 'channel'} channel.`}
      </Text>
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      {/* Top Channel Header */}
      <View className="flex-row items-center justify-between px-3 py-2.5 bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
        <View className="flex-row items-center gap-2 flex-1 mr-2">
          <Pressable onPress={() => router.back()} className="p-1.5">
            <ArrowLeft size={19} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setShowChannelsDrawer(true)}
            className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900"
          >
            <Menu size={18} color="#71717a" />
          </Pressable>
          <View className="flex-1">
            <View className="flex-row items-center gap-1">
              <Hash size={15} color="#71717a" />
              <Text
                className="text-base font-bold text-zinc-900 dark:text-zinc-100 shrink"
                numberOfLines={1}
              >
                {channel?.name || 'channel'}
              </Text>
            </View>
            <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
              {channel?.topic || `This is the start of the #${channel?.name || 'channel'} channel.`}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => setShowPinnedModal(true)}
            className="p-2 rounded-lg active:bg-zinc-100 dark:active:bg-zinc-900"
          >
            <Pin size={18} color="#71717a" />
          </Pressable>
          <Pressable
            onPress={() => setShowMembersDrawer(true)}
            className="p-2 rounded-lg active:bg-zinc-100 dark:active:bg-zinc-900"
          >
            <Users size={18} color="#71717a" />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        className="flex-1 bg-zinc-50 dark:bg-zinc-900"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {detailQuery.isLoading || messagesQuery.isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator />
          </View>
        ) : !conversationId ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-sm font-medium text-zinc-500 text-center">
              This channel does not support text messages.
            </Text>
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            ListHeaderComponent={welcomeHeader}
            contentContainerStyle={{ paddingBottom: 16 }}
            onRefresh={() => messagesQuery.refetch()}
            refreshing={messagesQuery.isRefetching}
          />
        )}

        {/* Composer */}
        <View className="bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 px-3 py-2.5">
          {replyTo || editingMsg ? (
            <View className="mb-2 flex-row items-center justify-between rounded-lg bg-zinc-100 dark:bg-zinc-900 px-3 py-1.5">
              <Text className="text-xs text-zinc-600 dark:text-zinc-300 flex-1" numberOfLines={1}>
                {editingMsg ? `Editing: ${editingMsg.body}` : `Replying to: ${replyTo?.body}`}
              </Text>
              <Pressable
                onPress={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                  setBody('');
                }}
                className="ml-2 p-0.5"
              >
                <X size={14} color="#71717a" />
              </Pressable>
            </View>
          ) : null}

          <View className="flex-row items-end gap-2">
            <Pressable
              onPress={() => setShowEncryptionInfo(true)}
              className="mb-1.5 p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900"
            >
              <Lock
                size={15}
                color={detailQuery.data?.space.encryptionEnabled ? '#10b981' : '#71717a'}
              />
            </Pressable>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder={`Message #${channel?.name || 'channel'}`}
              placeholderTextColor="#71717a"
              multiline
              className="flex-1 max-h-28 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <Pressable
              disabled={!body.trim() || sendMutation.isPending || !conversationId}
              onPress={() => sendMutation.mutate()}
              className={`mb-0.5 h-9 w-9 items-center justify-center rounded-xl ${
                body.trim() ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-800'
              }`}
            >
              <Send size={16} color={body.trim() ? '#3b82f6' : '#71717a'} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Channel Drawer Modal */}
      <Modal
        visible={showChannelsDrawer}
        transparent
        animationType="fade"
        onRequestClose={() => setShowChannelsDrawer(false)}
      >
        <View className="flex-1 flex-row bg-black/60">
          <View className="w-4/5 max-w-[320px] bg-zinc-950 h-full pt-12 pb-6 border-r border-zinc-800">
            <View className="flex-row items-center justify-between px-4 pb-3 border-b border-zinc-800">
              <View className="flex-1 mr-2">
                <Text className="text-base font-bold text-zinc-100" numberOfLines={1}>
                  {detailQuery.data?.space.name || 'Space'}
                </Text>
                <Text className="text-xs text-zinc-500">
                  {detailQuery.data?.space.memberCount || members.length} members
                </Text>
              </View>
              <View className="flex-row items-center gap-1">
                <Pressable
                  onPress={() => inviteMutation.mutate()}
                  className="p-2 rounded-lg bg-zinc-900"
                >
                  <UserPlus size={16} color="#a1a1aa" />
                </Pressable>
                <Pressable onPress={() => setShowChannelsDrawer(false)} className="p-2">
                  <X size={18} color="#a1a1aa" />
                </Pressable>
              </View>
            </View>

            <ScrollView className="flex-1 pt-3">
              {groupedChannels.uncategorized.map(renderChannelRow)}
              {groupedChannels.categorized.map(({ category, channels }) => (
                <View key={category.id} className="mt-4">
                  <Text className="px-4 mb-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    {category.name}
                  </Text>
                  {channels.map(renderChannelRow)}
                </View>
              ))}
            </ScrollView>
          </View>
          <Pressable className="flex-1" onPress={() => setShowChannelsDrawer(false)} />
        </View>
      </Modal>

      {/* Member List Drawer Modal */}
      <Modal
        visible={showMembersDrawer}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMembersDrawer(false)}
      >
        <View className="flex-1 flex-row bg-black/60">
          <Pressable className="flex-1" onPress={() => setShowMembersDrawer(false)} />
          <View className="w-4/5 max-w-[300px] bg-zinc-950 h-full pt-12 pb-6 border-l border-zinc-800">
            <View className="flex-row items-center justify-between px-4 pb-3 border-b border-zinc-800">
              <Text className="text-base font-bold text-zinc-100">Members</Text>
              <Pressable onPress={() => setShowMembersDrawer(false)} className="p-1.5">
                <X size={18} color="#a1a1aa" />
              </Pressable>
            </View>

            {membersQuery.isLoading ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator />
              </View>
            ) : (
              <ScrollView className="flex-1 pt-3">
                <Text className="px-4 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  {hasPresence ? `Online — ${onlineMembers.length}` : `Members — ${onlineMembers.length}`}
                </Text>
                {onlineMembers.map((m) => renderMemberRow(m, false))}

                {hasPresence && offlineMembers.length > 0 ? (
                  <View className="mt-4">
                    <Text className="px-4 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Offline — {offlineMembers.length}
                    </Text>
                    {offlineMembers.map((m) => renderMemberRow(m, true))}
                  </View>
                ) : null}
              </ScrollView>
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
                  <View className="mb-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                    <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      {item.senderProfile?.name || item.senderProfile?.username || 'Member'}
                    </Text>
                    <Text className="mt-1 text-sm text-zinc-900 dark:text-zinc-100">{item.body}</Text>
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

      {/* Message Action Sheet */}
      <Modal
        visible={Boolean(activeActionMsg)}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveActionMsg(null)}
      >
        <Pressable
          className="flex-1 justify-end bg-black/50"
          onPress={() => setActiveActionMsg(null)}
        >
          <View className="rounded-t-3xl bg-white dark:bg-zinc-950 p-5 pb-8 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row justify-around mb-4">
              {REACTION_CHOICES.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    const target = activeActionMsg;
                    setActiveActionMsg(null);
                    if (target && conversationId) {
                      chatApi
                        .addReaction(conversationId, target.id, emoji)
                        .then(() =>
                          queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
                        );
                    }
                  }}
                  className="h-11 w-11 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-900"
                >
                  <Text className="text-xl">{emoji}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => {
                setReplyTo(activeActionMsg);
                setEditingMsg(null);
                setActiveActionMsg(null);
              }}
              className="py-3 border-t border-zinc-200 dark:border-zinc-800"
            >
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Reply</Text>
            </Pressable>
            {activeActionMsg?.senderId === profile?.userId ? (
              <>
                <Pressable
                  onPress={() => {
                    setEditingMsg(activeActionMsg);
                    setReplyTo(null);
                    setBody(activeActionMsg?.body || '');
                    setActiveActionMsg(null);
                  }}
                  className="py-3 border-t border-zinc-200 dark:border-zinc-800"
                >
                  <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Edit</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const target = activeActionMsg;
                    setActiveActionMsg(null);
                    if (target && conversationId) {
                      chatApi
                        .deleteMessage(conversationId, target.id)
                        .then(() =>
                          queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
                        );
                    }
                  }}
                  className="py-3 border-t border-zinc-200 dark:border-zinc-800"
                >
                  <Text className="text-sm font-medium text-red-500">Delete</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      {/* Encryption Info Modal */}
      <Modal
        visible={showEncryptionInfo}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEncryptionInfo(false)}
      >
        <Pressable
          className="flex-1 items-center justify-center bg-black/50 px-6"
          onPress={() => setShowEncryptionInfo(false)}
        >
          <View className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-950 p-5 border border-zinc-200 dark:border-zinc-800">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Channel Encryption
            </Text>
            <Text className="mt-2 text-xs leading-5 text-zinc-500">
              Recent messages in #{channel?.name || 'channel'}: {encryptedCount} of {messages.length}{' '}
              encrypted. Private Space text channels upgrade automatically when members publish device keys.
            </Text>
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}
