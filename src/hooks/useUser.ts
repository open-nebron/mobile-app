import { useQuery } from '@tanstack/react-query';
import { profileApi } from '@/lib/profile-api';
import type { Conversation, UserProfile } from '@/types';

export function useUser(userId?: string | null) {
  return useQuery<UserProfile>({
    queryKey: ['user-by-id', userId],
    queryFn: () => profileApi.getUserById(userId!),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useConversationDisplay(conversation?: Conversation | null) {
  const isDirect = conversation?.kind === 'direct';
  const peerId = isDirect
    ? conversation?.peerUserId || conversation?.senderId || null
    : null;
  const shouldFetch = Boolean(peerId && !conversation?.peerProfile?.username);
  const { data: fetchedPeer } = useUser(shouldFetch ? peerId : null);

  const peer = fetchedPeer || conversation?.peerProfile || null;
  const title =
    conversation?.kind === 'group'
      ? conversation?.name || 'Group Chat'
      : peer?.name || peer?.username || 'Direct Chat';

  return {
    isDirect: Boolean(isDirect),
    peerId,
    peer,
    title,
    avatarUrl: isDirect ? peer?.avatarUrl || null : null,
    verified: Boolean(isDirect && peer?.verified),
  };
}
