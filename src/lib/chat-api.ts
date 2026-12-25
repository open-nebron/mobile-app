import type {
  ChatMessage,
  Conversation,
  ConversationInvite,
  ConversationMember,
  MentionsResponse,
  MessageTranslationResult,
  MuteState,
  ReactionSummary,
  SearchMessageResult,
  SpaceThread,
  StarredMessage,
  UserRelationship,
} from '@/types/chat';
import { apiRequest } from './api-client';

function unwrapData<T>(res: T | { data: T }): T {
  return res && typeof res === 'object' && 'data' in res
    ? (res as { data: T }).data
    : (res as T);
}

export const chatApi = {
  async listConversations(
    params: { kind?: 'direct' | 'group' | 'all'; before?: string; limit?: number } = {}
  ): Promise<Conversation[]> {
    const sp = new URLSearchParams();
    if (params.kind) sp.set('kind', params.kind);
    if (params.before) sp.set('before', params.before);
    if (params.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    const res = await apiRequest<{ data: Conversation[] }>('chat', `/conversations${q}`);
    return res.data || [];
  },

  async listRequests(): Promise<Conversation[]> {
    const res = await apiRequest<{ data: Conversation[] }>('chat', '/conversations/requests');
    return res.data || [];
  },

  async acceptRequest(conversationId: string): Promise<Conversation> {
    return apiRequest<Conversation>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/accept-request`,
      { method: 'POST' }
    );
  },

  async rejectRequest(conversationId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/reject-request`,
      { method: 'POST' }
    );
  },

  async createDirect(peerUserId: string): Promise<{
    conversationId: string;
    requestState?: 'active' | 'pending' | 'rejected' | null;
  }> {
    const raw = await apiRequest<any>('chat', '/conversations', {
      method: 'POST',
      body: JSON.stringify({ peerUserId }),
    });
    const payload = unwrapData<any>(raw);
    return {
      conversationId: payload?.conversationId ?? payload?.id ?? '',
      requestState: payload?.requestState ?? payload?.request_state ?? null,
    };
  },

  async createGroup(name: string, memberIds: string[]): Promise<{ conversationId: string }> {
    const raw = await apiRequest<any>('chat', '/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, memberIds }),
    });
    const payload = unwrapData<any>(raw);
    return {
      conversationId: payload?.conversationId ?? payload?.id ?? '',
    };
  },

  async listMembers(
    conversationId: string,
    params: { before?: string; limit?: number } = {}
  ): Promise<{ data: ConversationMember[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.before) sp.set('before', params.before);
    if (params.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<{ data: ConversationMember[]; hasMore: boolean }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/members${q}`
    );
  },

  async addMembers(conversationId: string, userIds: string[]): Promise<void> {
    await apiRequest('chat', `/conversations/${encodeURIComponent(conversationId)}/members`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },

  async removeMember(conversationId: string, userId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  async renameGroup(conversationId: string, name: string): Promise<void> {
    await apiRequest('chat', `/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },

  async updateMemberRole(
    conversationId: string,
    userId: string,
    role: 'admin' | 'member'
  ): Promise<{ conversationId: string; userId: string; role: 'admin' | 'member' }> {
    const res = await apiRequest<{
      data: { conversationId: string; userId: string; role: 'admin' | 'member' };
    }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }
    );
    return unwrapData(res);
  },

  async listInvites(conversationId: string): Promise<ConversationInvite[]> {
    const res = await apiRequest<{ data: ConversationInvite[] }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/invites`
    );
    return res.data || [];
  },

  async createInvite(
    conversationId: string,
    params: { expiresInHours?: number; maxUses?: number } = {}
  ): Promise<ConversationInvite> {
    const res = await apiRequest<{ data: ConversationInvite }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/invites`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return unwrapData(res);
  },

  async revokeInvite(conversationId: string, code: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/invites/${encodeURIComponent(code)}`,
      { method: 'DELETE' }
    );
  },

  async joinConversation(code: string): Promise<Conversation> {
    const res = await apiRequest<{ data: Conversation }>(
      'chat',
      `/conversations/join/${encodeURIComponent(code)}`,
      { method: 'POST' }
    );
    return unwrapData(res);
  },

  async listMessages(
    conversationId: string,
    params: { before?: string; limit?: number } = {}
  ): Promise<{ data: ChatMessage[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.before) sp.set('before', params.before);
    if (params.limit) sp.set('limit', String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<{ data: ChatMessage[]; hasMore: boolean }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages${q}`
    );
  },

  async sendMessageHttp(
    conversationId: string,
    body: string,
    options: {
      clientId?: string;
      replyToId?: string;
      forwardOf?: { messageId: string; conversationId: string; senderId?: string };
      encryptionFallback?: 'encrypt_error';
    } = {}
  ): Promise<{ message: ChatMessage }> {
    const raw = await apiRequest<any>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          body,
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
          ...(options.forwardOf ? { forwardOf: options.forwardOf } : {}),
          ...(options.encryptionFallback ? { encryptionFallback: options.encryptionFallback } : {}),
        }),
      }
    );
    if (raw?.message) return { message: raw.message };
    if (raw?.data) return { message: raw.data };
    return { message: raw as ChatMessage };
  },

  async sendStickerMessage(
    conversationId: string,
    stickerId: string,
    replyToId?: string
  ): Promise<ChatMessage> {
    const res = await apiRequest<{ data: ChatMessage }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/sticker`,
      {
        method: 'POST',
        body: JSON.stringify({
          stickerId,
          ...(replyToId ? { replyToId } : {}),
        }),
      }
    );
    return unwrapData(res);
  },

  async editMessage(conversationId: string, messageId: string, body: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      }
    );
  },

  async deleteMessage(conversationId: string, messageId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' }
    );
  },

  async markRead(conversationId: string, messageId?: string): Promise<void> {
    if (!messageId) return;
    await apiRequest('chat', `/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    });
  },

  async addReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<{ reactions: ReactionSummary[] }> {
    const res = await apiRequest<{ data: { reactions: ReactionSummary[] } }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'PUT' }
    );
    return res?.data || { reactions: [] };
  },

  async removeReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<{ reactions: ReactionSummary[] }> {
    const res = await apiRequest<{ data: { reactions: ReactionSummary[] } }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'DELETE' }
    );
    return res?.data || { reactions: [] };
  },

  async starMessage(conversationId: string, messageId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/star`,
      { method: 'POST' }
    );
  },

  async unstarMessage(conversationId: string, messageId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/star`,
      { method: 'DELETE' }
    );
  },

  async listStarred(
    params: { limit?: number; before?: string } = {}
  ): Promise<{ data: StarredMessage[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<{ data: StarredMessage[]; hasMore: boolean }>('chat', `/starred${q}`);
  },

  async translateMessage(
    messageId: string,
    targetLang?: string
  ): Promise<MessageTranslationResult> {
    const qs = targetLang ? `?lang=${encodeURIComponent(targetLang)}` : '';
    return apiRequest<MessageTranslationResult>(
      'chat',
      `/messages/${encodeURIComponent(messageId)}/translate${qs}`,
      { method: 'POST' }
    );
  },

  async searchMessages(
    q: string,
    conversationId?: string,
    limit = 20
  ): Promise<SearchMessageResult[]> {
    if (!q.trim()) return [];
    const sp = new URLSearchParams();
    sp.set('q', q.trim());
    if (conversationId) sp.set('conversationId', conversationId);
    if (limit) sp.set('limit', String(limit));
    const res = await apiRequest<{ data: SearchMessageResult[] }>(
      'chat',
      `/search/messages?${sp.toString()}`
    );
    return res.data || [];
  },

  async listMentions(
    params: { limit?: number; before?: string } = {}
  ): Promise<MentionsResponse> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<MentionsResponse>('chat', `/users/me/mentions${q}`);
  },

  async markMentionsRead(params?: {
    conversationId?: string;
    messageId?: string;
  }): Promise<{ ok: boolean; markedCount: number }> {
    return apiRequest<{ ok: boolean; markedCount: number }>(
      'chat',
      '/users/me/mentions/read',
      {
        method: 'POST',
        body: JSON.stringify(params ?? {}),
      }
    );
  },

  async listPinnedMessages(conversationId: string): Promise<{ data: ChatMessage[] }> {
    return apiRequest<{ data: ChatMessage[] }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/pinned?limit=30`
    );
  },

  async pinMessage(conversationId: string, messageId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/pin`,
      { method: 'POST' }
    );
  },

  async unpinMessage(conversationId: string, messageId: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/pin`,
      { method: 'DELETE' }
    );
  },

  async listForumThreads(
    conversationId: string,
    params: { tag?: string; limit?: number } = {}
  ): Promise<{ threads: SpaceThread[]; availableTags: string[] }> {
    const qs = new URLSearchParams();
    if (params.tag) qs.set('tag', params.tag);
    if (params.limit) qs.set('limit', String(params.limit));
    const q = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/forum/threads${q}`
    );
  },

  async createForumThread(
    conversationId: string,
    input: { title: string; body: string; tags?: string[] }
  ): Promise<{ thread: SpaceThread; starterMessage: ChatMessage }> {
    return apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/forum/threads`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  async listChannelThreads(conversationId: string): Promise<{ threads: SpaceThread[] }> {
    return apiRequest<{ threads: SpaceThread[] }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/threads?includeArchived=true`
    );
  },

  async createThread(
    conversationId: string,
    messageId: string,
    title?: string
  ): Promise<{ thread: SpaceThread }> {
    return apiRequest<{ thread: SpaceThread }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/thread`,
      {
        method: 'POST',
        body: JSON.stringify({ title }),
      }
    );
  },

  async getThreadByMessage(
    conversationId: string,
    messageId: string
  ): Promise<{ thread: SpaceThread }> {
    return apiRequest<{ thread: SpaceThread }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/thread`
    );
  },

  async getUsersKeyStatus(userIds: string[]): Promise<{ status: Record<string, boolean> }> {
    if (userIds.length === 0) return { status: {} };
    return apiRequest<{ status: Record<string, boolean> }>('core', '/keys/status', {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },

  async getRelationship(userId: string): Promise<UserRelationship> {
    const res = await apiRequest<any>('core', `/relationships/${encodeURIComponent(userId)}`);
    const muteState: MuteState = res?.mute || res?.muted || {
      calls: false,
      messages: false,
      until: null,
    };
    return {
      blocked: Boolean(res?.blocked),
      mute: muteState,
      muted: muteState,
    };
  },

  async blockUser(userId: string): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/block`, {
      method: 'POST',
    });
  },

  async unblockUser(userId: string): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/block`, {
      method: 'DELETE',
    });
  },

  async muteUser(
    userId: string,
    options: { calls?: boolean; messages?: boolean; until?: string | null } = {
      calls: true,
      messages: true,
    }
  ): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/mute`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
  },

  async unmuteUser(userId: string): Promise<void> {
    await apiRequest('core', `/relationships/${encodeURIComponent(userId)}/mute`, {
      method: 'DELETE',
    });
  },

  async setPresenceOverride(
    state: 'active' | 'away' | 'focus' | 'hidden' | null
  ): Promise<{ state: string; publicState: string; override: string | null }> {
    return apiRequest('chat', '/presence/override', {
      method: 'PUT',
      body: JSON.stringify({ state }),
    });
  },

  async getPresence(
    userId: string
  ): Promise<{ userId: string; state: string; publicState: string; override?: string | null }> {
    return apiRequest('chat', `/presence/${encodeURIComponent(userId)}`);
  },
};
