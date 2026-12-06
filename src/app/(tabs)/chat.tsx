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
import { formatDistanceToNowStrict } from 'date-fns';
import { Check, Lock, Plus, Search, Users, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { chatApi } from '@/lib/chat-api';
import { socialApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/useProfile';
import type { Conversation, UserFollowItem } from '@/types';

type ChatFilter = 'all' | 'groups' | 'requests';

export default function ChatTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const [filter, setFilter] = React.useState<ChatFilter>('all');
  const [search, setSearch] = React.useState('');
  const [newChatOpen, setNewChatOpen] = React.useState(false);
  const [newMode, setNewMode] = React.useState<'dm' | 'group'>('dm');
  const [groupName, setGroupName] = React.useState('');
  const [userSearch, setUserSearch] = React.useState('');
  const [selectedPeers, setSelectedPeers] = React.useState<UserFollowItem[]>([]);
  const [creating, setCreating] = React.useState(false);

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
    enabled: newChatOpen && userSearch.trim().length > 0,
  });

  const listData = React.useMemo(() => {
    let source: Conversation[] =
      filter === 'requests'
        ? requestsQuery.data || []
        : conversationsQuery.data || [];

    if (filter === 'groups') {
      source = source.filter((c) => c.kind === 'group');
    }

    const q = search.trim().toLowerCase();
    if (!q) return source;
    return source.filter((c) => {
      const title =
        c.kind === 'group'
          ? c.name || 'Group Chat'
          : c.peerProfile?.name || c.peerProfile?.username || 'Direct Chat';
      return title.toLowerCase().includes(q);
    });
  }, [filter, search, conversationsQuery.data, requestsQuery.data]);

  const openConversation = (convId: string) => {
    router.push(`/chat/${convId}` as never);
  };

  const handleStartDm = async (peer: UserFollowItem) => {
    setCreating(true);
    try {
      const res = await chatApi.createDirect(peer.userId);
      setNewChatOpen(false);
      setUserSearch('');
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (res.conversationId) openConversation(res.conversationId);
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
    } finally {
      setCreating(false);
    }
  };

  const requestsCount = requestsQuery.data?.length ?? 0;

  return (
    <Screen edges={['top', 'left', 'right']}>
      {/* Header */}
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
          Messages
        </Text>
        <Pressable
          onPress={() => setNewChatOpen(true)}
          className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-zinc-900 items-center justify-center"
          accessibilityLabel="New conversation"
        >
          <Plus size={18} color="#71717a" />
        </Pressable>
      </View>

      {/* Search & Filter Tabs */}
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
        </View>

        <View className="flex-row gap-2">
          {([
            { key: 'all', label: 'All' },
            { key: 'groups', label: 'Groups' },
            {
              key: 'requests',
              label: requestsCount > 0 ? `Requests (${requestsCount})` : 'Requests',
            },
          ] as const).map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={conversationsQuery.isRefetching}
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
            <View className="py-16 px-6 items-center gap-2">
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {filter === 'requests' ? 'No message requests' : 'No conversations yet'}
              </Text>
              <Text className="text-xs text-zinc-500 text-center">
                Tap + in the top right to message someone or start a group.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const title =
            item.kind === 'group'
              ? item.name || 'Group Chat'
              : item.peerProfile?.name || item.peerProfile?.username || 'Direct Chat';
          const avatarUrl = item.kind === 'direct' ? item.peerProfile?.avatarUrl : null;
          const timeLabel = item.lastMessageAt
            ? formatDistanceToNowStrict(new Date(item.lastMessageAt), { addSuffix: false })
            : '';
          const lastText = item.lastMessage
            ? item.lastMessage.encrypted && !item.lastMessage.body
              ? 'Encrypted message'
              : item.lastMessage.body
            : 'No messages yet';

          return (
            <Pressable
              onPress={() => openConversation(item.id)}
              className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 active:bg-zinc-100 dark:active:bg-zinc-900"
            >
              {item.kind === 'group' ? (
                <View className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-800 items-center justify-center">
                  <Users size={18} color="#71717a" />
                </View>
              ) : (
                <Avatar uri={avatarUrl} name={title} size="md" />
              )}

              <View className="flex-1 min-w-0">
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                    <Text
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                      numberOfLines={1}
                    >
                      {title}
                    </Text>
                    {item.lastMessage?.encrypted && <Lock size={11} color="#10b981" />}
                  </View>
                  {Boolean(timeLabel) && (
                    <Text className="text-[11px] text-zinc-500">{timeLabel}</Text>
                  )}
                </View>

                <View className="flex-row items-center justify-between gap-2 mt-0.5">
                  <Text className="text-xs text-zinc-500 flex-1" numberOfLines={1}>
                    {lastText}
                  </Text>
                  {item.unreadCount > 0 && (
                    <View className="min-w-5 h-5 px-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 items-center justify-center">
                      <Text className="text-[10px] font-bold text-white dark:text-zinc-950">
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      {/* New Chat / Group Modal */}
      <Modal
        visible={newChatOpen}
        animationType="slide"
        onRequestClose={() => setNewChatOpen(false)}
      >
        <View className="flex-1 bg-zinc-50 dark:bg-zinc-950">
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
              {(['dm', 'group'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setNewMode(m)}
                  className={`flex-1 py-2 rounded-xl border items-center ${
                    newMode === m
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-300 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      newMode === m
                        ? 'text-white dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {m === 'dm' ? 'Direct Message' : 'New Group'}
                  </Text>
                </Pressable>
              ))}
            </View>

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
              renderItem={({ item }) => {
                const isSelected = selectedPeers.some((p) => p.userId === item.userId);
                return (
                  <Pressable
                    disabled={creating}
                    onPress={() => {
                      if (newMode === 'dm') {
                        handleStartDm(item);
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
                onPress={handleCreateGroup}
              />
            )}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
