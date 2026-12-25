import type {
  DiscoverSpaceItem,
  MuteDuration,
  PresignedUploadSlot,
  Space,
  SpaceAnalyticsResponse,
  SpaceAuditLogEntry,
  SpaceBan,
  SpaceCategory,
  SpaceChannel,
  SpaceChannelKind,
  SpaceCreateResponse,
  SpaceCustomEmoji,
  SpaceDetailResponse,
  SpaceInvite,
  SpaceJoinRequest,
  SpaceMember,
  SpaceMembersResponse,
  SpaceMutesResponse,
  SpacePermissionsResponse,
  SpaceRole,
  SpaceTemplateId,
  SpaceUnreadResponse,
  SpaceVisibility,
} from '@/types';
import { apiRequest } from './api-client';
import { normalizeMediaUrl, type ServerConfig } from './server-config';
import {
  normalizeAssetMime,
  uploadPresignedAsset,
  type MobileFileAsset,
} from './upload-helper';

export interface SpaceIconLike {
  name?: string | null;
  iconKey?: string | null;
  iconUrl?: string | null;
}

export function getSpaceInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'S';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase() || 'S';
  }
  return clean.slice(0, 2).toUpperCase() || 'S';
}

export function resolveSpaceAssetUri(
  keyOrUrl: string | null | undefined,
  config: ServerConfig
): string | null {
  const raw = (keyOrUrl || '').trim();
  if (!raw) return null;
  if (
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('file://') ||
    raw.startsWith('content://') ||
    raw.startsWith('data:') ||
    raw.startsWith('/nebron-media/')
  ) {
    return normalizeMediaUrl(raw, config) || null;
  }
  return normalizeMediaUrl(`/nebron-media/${raw.replace(/^\/+/, '')}`, config) || null;
}

export function resolveSpaceIconUri(
  space: SpaceIconLike | null | undefined,
  config: ServerConfig
): string | null {
  return resolveSpaceAssetUri(space?.iconUrl || space?.iconKey, config);
}

export function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/(?:spaces\/)?join\/([A-Za-z0-9_-]+)/);
  if (match) return match[1];
  const parts = trimmed.split('/').filter(Boolean);
  return parts[parts.length - 1] || trimmed;
}

export function groupChannelsByCategory(
  categories: SpaceCategory[],
  channels: SpaceChannel[]
): {
  categorized: Array<{ category: SpaceCategory; channels: SpaceChannel[] }>;
  uncategorized: SpaceChannel[];
} {
  const sortedCategories = [...categories].sort((a, b) => a.position - b.position);
  const sortedChannels = [...channels].sort((a, b) => a.position - b.position);

  const byCatId = new Map<string, SpaceChannel[]>();
  const uncategorized: SpaceChannel[] = [];

  for (const ch of sortedChannels) {
    if (ch.categoryId) {
      const list = byCatId.get(ch.categoryId) || [];
      list.push(ch);
      byCatId.set(ch.categoryId, list);
    } else {
      uncategorized.push(ch);
    }
  }

  return {
    categorized: sortedCategories.map((cat) => ({
      category: cat,
      channels: byCatId.get(cat.id) || [],
    })),
    uncategorized,
  };
}

export function getMemberRoleIds(member: SpaceMember): string[] {
  if (Array.isArray(member.roleIds)) return member.roleIds;
  return (member.roles || []).map((r) => (typeof r === 'string' ? r : r.id));
}

export const spacesApi = {
  async getMySpaces(): Promise<Space[]> {
    const res = await apiRequest<{ spaces: Space[] }>('spaces', '/spaces');
    return res.spaces || [];
  },

  async createSpace(input: {
    name: string;
    description?: string | null;
    visibility?: SpaceVisibility;
    category?: string | null;
  }): Promise<SpaceCreateResponse> {
    return apiRequest<SpaceCreateResponse>('spaces', '/spaces', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async createFromTemplate(input: {
    templateId: SpaceTemplateId;
    name: string;
    description?: string | null;
    visibility?: SpaceVisibility;
  }): Promise<SpaceCreateResponse> {
    return apiRequest<SpaceCreateResponse>('spaces', '/spaces/from-template', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async editSpace(
    spaceId: string,
    input: {
      name?: string;
      description?: string | null;
      iconKey?: string | null;
      bannerKey?: string | null;
      visibility?: SpaceVisibility;
      category?: string | null;
    }
  ): Promise<Space> {
    const res = await apiRequest<{ space: Space }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.space;
  },

  async deleteSpace(spaceId: string): Promise<void> {
    await apiRequest<void>('spaces', `/spaces/${encodeURIComponent(spaceId)}`, {
      method: 'DELETE',
    });
  },

  async getSpaceDetail(spaceId: string): Promise<SpaceDetailResponse> {
    return apiRequest<SpaceDetailResponse>('spaces', `/spaces/${encodeURIComponent(spaceId)}`);
  },

  async joinViaInvite(code: string): Promise<{ space: Space; alreadyMember: boolean }> {
    return apiRequest<{ space: Space; alreadyMember: boolean }>(
      'spaces',
      `/spaces/join/${encodeURIComponent(extractInviteCode(code))}`,
      { method: 'POST' }
    );
  },

  async listInvites(spaceId: string): Promise<SpaceInvite[]> {
    const res = await apiRequest<{ invites: SpaceInvite[] }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/invites`
    );
    return res.invites || [];
  },

  async revokeInvite(spaceId: string, code: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/invites/${encodeURIComponent(code)}`,
      { method: 'DELETE' }
    );
  },

  async createCategory(spaceId: string, input: { name: string }): Promise<SpaceCategory> {
    const res = await apiRequest<{ category: SpaceCategory }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/categories`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.category;
  },

  async createChannel(
    spaceId: string,
    input: {
      name: string;
      kind: SpaceChannelKind;
      categoryId?: string | null;
      topic?: string | null;
      icon?: string | null;
      iconColor?: string | null;
    }
  ): Promise<SpaceChannel> {
    const res = await apiRequest<{ channel: SpaceChannel }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.channel;
  },

  async deleteChannel(spaceId: string, chId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}`,
      { method: 'DELETE' }
    );
  },

  async getMutes(spaceId: string): Promise<SpaceMutesResponse> {
    return apiRequest<SpaceMutesResponse>('spaces', `/spaces/${encodeURIComponent(spaceId)}/mutes`);
  },

  async muteSpace(spaceId: string, duration: MuteDuration): Promise<void> {
    await apiRequest('spaces', `/spaces/${encodeURIComponent(spaceId)}/mutes/space`, {
      method: 'POST',
      body: JSON.stringify({ duration }),
    });
  },

  async muteChannel(spaceId: string, chId: string, duration: MuteDuration): Promise<void> {
    await apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}/mutes`,
      {
        method: 'POST',
        body: JSON.stringify({ duration }),
      }
    );
  },

  async updateMyNickname(spaceId: string, nickname: string | null): Promise<void> {
    await apiRequest('spaces', `/spaces/${encodeURIComponent(spaceId)}/members/me`, {
      method: 'PATCH',
      body: JSON.stringify({ nickname }),
    });
  },

  async kickMember(spaceId: string, userId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  async banMember(spaceId: string, userId: string, reason?: string | null): Promise<void> {
    await apiRequest('spaces', `/spaces/${encodeURIComponent(spaceId)}/bans`, {
      method: 'POST',
      body: JSON.stringify({ userId, ...(reason ? { reason } : {}) }),
    });
  },

  async listJoinRequests(spaceId: string): Promise<SpaceJoinRequest[]> {
    const res = await apiRequest<{ data: SpaceJoinRequest[] }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/join-requests?status=pending&limit=50`
    );
    return res.data || [];
  },

  async approveJoinRequest(spaceId: string, requestId: string): Promise<void> {
    await apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/join-requests/${encodeURIComponent(requestId)}/approve`,
      { method: 'POST' }
    );
  },

  async rejectJoinRequest(spaceId: string, requestId: string): Promise<void> {
    await apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/join-requests/${encodeURIComponent(requestId)}/reject`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  async listMembers(
    spaceId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<SpaceMembersResponse> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const query = qs.toString();
    return apiRequest<SpaceMembersResponse>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/members${query ? `?${query}` : ''}`
    );
  },

  async createInvite(
    spaceId: string,
    input: { maxUses?: number | null; expiresInHours?: number | null } = {}
  ): Promise<SpaceInvite> {
    const res = await apiRequest<{ invite: SpaceInvite }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/invites`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.invite;
  },

  async getChannelPermissions(
    spaceId: string,
    channelId: string,
    userId: string
  ): Promise<SpacePermissionsResponse> {
    return apiRequest<SpacePermissionsResponse>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/permissions/${encodeURIComponent(userId)}`
    );
  },

  async getSpaceUnread(spaceId: string): Promise<SpaceUnreadResponse> {
    return apiRequest<SpaceUnreadResponse>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/unread`
    );
  },

  async discoverSpaces(params?: {
    q?: string;
    category?: string;
    limit?: number;
    before?: string;
  }): Promise<{ data: DiscoverSpaceItem[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ data: DiscoverSpaceItem[]; hasMore: boolean; nextCursor: string | null }>(
      'spaces',
      `/spaces/discover${suffix}`
    );
  },

  async requestJoinSpace(spaceId: string): Promise<{
    status: 'joined' | 'already_member' | 'pending';
    joined: boolean;
    alreadyMember: boolean;
  }> {
    return apiRequest('spaces', `/spaces/${encodeURIComponent(spaceId)}/request-join`, {
      method: 'POST',
    });
  },

  async setSpaceEncryption(spaceId: string, enabled: boolean): Promise<Space> {
    const res = await apiRequest<{ space: Space }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/encryption`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    );
    return res.space;
  },

  async listBans(spaceId: string): Promise<SpaceBan[]> {
    const res = await apiRequest<{ bans: SpaceBan[] }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/bans`
    );
    return res.bans || [];
  },

  async unbanMember(spaceId: string, userId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/bans/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  },

  async listRoles(spaceId: string): Promise<SpaceRole[]> {
    const res = await apiRequest<{ roles: SpaceRole[] }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/roles`
    );
    return res.roles || [];
  },

  async createRole(
    spaceId: string,
    input: { name: string; color?: string | null; permissions?: string; position?: number }
  ): Promise<SpaceRole> {
    const res = await apiRequest<{ role: SpaceRole }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/roles`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.role;
  },

  async editRole(
    spaceId: string,
    roleId: string,
    input: { name?: string; color?: string | null; permissions?: string; position?: number }
  ): Promise<SpaceRole> {
    const res = await apiRequest<{ role: SpaceRole }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.role;
  },

  async deleteRole(spaceId: string, roleId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/roles/${encodeURIComponent(roleId)}`,
      { method: 'DELETE' }
    );
  },

  async assignMemberRoles(
    spaceId: string,
    userId: string,
    roleIds: string[]
  ): Promise<SpaceMember> {
    const res = await apiRequest<{ member: SpaceMember }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(userId)}/roles`,
      {
        method: 'PUT',
        body: JSON.stringify({ roleIds }),
      }
    );
    return res.member;
  },

  async editCategory(
    spaceId: string,
    catId: string,
    input: { name?: string; position?: number }
  ): Promise<SpaceCategory> {
    const res = await apiRequest<{ category: SpaceCategory }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/categories/${encodeURIComponent(catId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.category;
  },

  async deleteCategory(spaceId: string, catId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/categories/${encodeURIComponent(catId)}`,
      { method: 'DELETE' }
    );
  },

  async editChannel(
    spaceId: string,
    chId: string,
    input: {
      name?: string;
      topic?: string | null;
      categoryId?: string | null;
      position?: number;
      slowModeSeconds?: number;
      icon?: string | null;
      iconColor?: string | null;
      permissionOverrides?: Array<{
        targetType: 'role' | 'member';
        targetId: string;
        allow: string;
        deny: string;
      }>;
    }
  ): Promise<SpaceChannel> {
    const res = await apiRequest<{ channel: SpaceChannel }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.channel;
  },

  async getAuditLog(
    spaceId: string,
    params?: { limit?: number; before?: string; action?: string }
  ): Promise<{ data: SpaceAuditLogEntry[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    if (params?.action && params.action !== 'all') qs.set('action', params.action);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/audit-log${suffix}`
    );
  },

  async getAnalytics(
    spaceId: string,
    period: '7d' | '30d' | '90d' = '30d'
  ): Promise<SpaceAnalyticsResponse> {
    return apiRequest<SpaceAnalyticsResponse>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/analytics?period=${encodeURIComponent(period)}`
    );
  },

  async listEmojis(spaceId: string): Promise<SpaceCustomEmoji[]> {
    const res = await apiRequest<{ emojis: SpaceCustomEmoji[] }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/emojis`
    );
    return res.emojis || [];
  },

  async deleteEmoji(spaceId: string, emojiId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/emojis/${encodeURIComponent(emojiId)}`,
      { method: 'DELETE' }
    );
  },

  async getSpaceAssetUploadUrl(
    spaceId: string,
    input: {
      kind: 'icon' | 'banner';
      contentType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
      contentLength?: number;
    }
  ): Promise<PresignedUploadSlot & { objectKey: string }> {
    return apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/assets/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  async uploadSpaceAsset(
    spaceId: string,
    kind: 'icon' | 'banner',
    asset: MobileFileAsset,
    serverConfig: ServerConfig
  ): Promise<string> {
    const rawMime = normalizeAssetMime(asset);
    const contentType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' =
      rawMime === 'image/png' ||
      rawMime === 'image/jpeg' ||
      rawMime === 'image/webp' ||
      rawMime === 'image/gif'
        ? rawMime
        : 'image/jpeg';
    const contentLength = Math.min(5 * 1024 * 1024, Math.max(1024, asset.fileSize || 65536));
    const slot = await this.getSpaceAssetUploadUrl(spaceId, {
      kind,
      contentType,
      contentLength,
    });
    await uploadPresignedAsset(slot, { ...asset, mimeType: contentType }, serverConfig);
    return slot.objectKey;
  },

  async getEmojiUploadUrl(
    spaceId: string,
    input: { contentType: 'image/png' | 'image/gif'; contentLength: number }
  ): Promise<PresignedUploadSlot & { objectKey: string }> {
    return apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/emojis/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  async confirmEmoji(
    spaceId: string,
    input: { name: string; objectKey: string }
  ): Promise<SpaceCustomEmoji> {
    const res = await apiRequest<{ emoji: SpaceCustomEmoji }>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/emojis/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.emoji;
  },

  async updateAfkConfig(
    spaceId: string,
    input: { channelId: string | null; timeoutSeconds: number }
  ): Promise<{ afkChannelId: string | null; afkTimeoutSeconds: number }> {
    return apiRequest('spaces', `/spaces/${encodeURIComponent(spaceId)}/afk`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async updateWelcomeScreen(
    spaceId: string,
    config: {
      enabled: boolean;
      title?: string;
      description?: string;
      channels: Array<{ channelId: string; description: string }>;
    }
  ): Promise<{
    enabled: boolean;
    title?: string;
    description?: string;
    channels: Array<{ channelId: string; description: string }>;
  }> {
    const res = await apiRequest<{
      welcomeScreen: {
        enabled: boolean;
        title?: string;
        description?: string;
        channels: Array<{ channelId: string; description: string }>;
      };
    }>('spaces', `/spaces/${encodeURIComponent(spaceId)}/welcome`, {
      method: 'PATCH',
      body: JSON.stringify(config),
    });
    return res.welcomeScreen;
  },

  async joinVoiceChannel(
    spaceId: string,
    chId: string
  ): Promise<{
    roomName: string;
    token: string;
    livekitUrl: string;
    canPublish?: boolean;
    canPublishVideo?: boolean;
    videoLimitReached?: boolean;
    videoLimit?: number;
    serverMuted?: boolean;
    serverDeafened?: boolean;
    isAfkChannel?: boolean;
    participants?: Array<{
      userId: string;
      username?: string;
      name?: string;
      avatarUrl?: string;
      muted?: boolean;
      deafened?: boolean;
      serverMuted?: boolean;
      serverDeafened?: boolean;
    }>;
  }> {
    return apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}/voice/join`,
      { method: 'POST' }
    );
  },

  async leaveVoiceChannel(spaceId: string, chId: string): Promise<void> {
    await apiRequest<void>(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}/voice/leave`,
      { method: 'POST' }
    );
  },

  async getVoiceState(
    spaceId: string,
    chId: string
  ): Promise<{
    participants: Array<{
      userId: string;
      username?: string;
      name?: string;
      avatarUrl?: string;
      muted?: boolean;
      deafened?: boolean;
      serverMuted?: boolean;
      serverDeafened?: boolean;
    }>;
  }> {
    return apiRequest(
      'spaces',
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(chId)}/voice-state`
    );
  },

  async getVoicePreferences(): Promise<{
    userId: string;
    pushToTalk: boolean;
    pttKey: string;
    afkAutoMove: boolean;
  }> {
    return apiRequest('spaces', '/users/me/voice-preferences');
  },

  async updateVoicePreferences(patch: {
    pushToTalk?: boolean;
    pttKey?: string;
    afkAutoMove?: boolean;
  }): Promise<{
    userId: string;
    pushToTalk: boolean;
    pttKey: string;
    afkAutoMove: boolean;
  }> {
    return apiRequest('spaces', '/users/me/voice-preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getActiveFriendsInVoice(userIds: string[]): Promise<{
    active: Array<{
      userId: string;
      isCommonSpace: boolean;
      canJoin: boolean;
      spaceId: string | null;
      spaceName: string | null;
      spaceIconUrl: string | null;
      channelId: string | null;
      channelName: string | null;
      muted: boolean;
      deafened: boolean;
      joinedAt?: string;
      totalCount?: number;
      others?: Array<{
        userId: string;
        username: string;
        name: string | null;
        avatarUrl: string | null;
      }>;
    }>;
  }> {
    if (!userIds.length) return { active: [] };
    return apiRequest('spaces', '/voice/active-friends', {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },
};
