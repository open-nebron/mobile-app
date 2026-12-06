import type {
  DiscoverSpaceItem,
  Space,
  SpaceCategory,
  SpaceChannel,
  SpaceCreateResponse,
  SpaceDetailResponse,
  SpaceInvite,
  SpaceMember,
  SpaceMembersResponse,
  SpacePermissionsResponse,
  SpaceUnreadResponse,
  SpaceVisibility,
} from '@/types';
import { apiRequest } from './api-client';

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

  async getSpaceDetail(spaceId: string): Promise<SpaceDetailResponse> {
    return apiRequest<SpaceDetailResponse>('spaces', `/spaces/${encodeURIComponent(spaceId)}`);
  },

  async joinViaInvite(code: string): Promise<{ space: Space; alreadyMember: boolean }> {
    return apiRequest<{ space: Space; alreadyMember: boolean }>(
      'spaces',
      `/spaces/join/${encodeURIComponent(code.trim())}`,
      { method: 'POST' }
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
};
