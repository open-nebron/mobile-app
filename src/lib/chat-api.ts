import type { ChatMessage, Conversation, SpaceThread } from '@/types';
import { apiRequest } from './api-client';

function unwrapData<T>(res: T | { data: T }): T {
  return res && typeof res === 'object' && 'data' in res
    ? (res as { data: T }).data
    : (res as T);
}

export const chatApi = {
  async listConversations(params: { kind?: 'direct' | 'group' | 'all'; limit?: number } = {}): Promise<Conversation[]> {
    const sp = new URLSearchParams();
    if (params.kind) sp.set('kind', params.kind);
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
    options: { clientId?: string; replyToId?: string; encryptionFallback?: 'encrypt_error' } = {}
  ): Promise<{ message: ChatMessage }> {
    const raw = await apiRequest<any>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          body,
          ...(options.clientId ? { clientId: options.clientId } : {}),
          ...(options.replyToId ? { replyToId: options.replyToId } : {}),
          ...(options.encryptionFallback ? { encryptionFallback: options.encryptionFallback } : {}),
        }),
      }
    );
    if (raw?.message) return { message: raw.message };
    if (raw?.data) return { message: raw.data };
    return { message: raw as ChatMessage };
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
    await apiRequest('chat', `/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    });
  },

  async addReaction(conversationId: string, messageId: string, emoji: string): Promise<void> {
    await apiRequest(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      }
    );
  },

  async listPinnedMessages(conversationId: string): Promise<{ data: ChatMessage[] }> {
    return apiRequest<{ data: ChatMessage[] }>(
      'chat',
      `/conversations/${encodeURIComponent(conversationId)}/pinned?limit=30`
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
};
