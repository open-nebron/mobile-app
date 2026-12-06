import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequestMock = vi.fn();

vi.mock('../api-client', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

import { groupChannelsByCategory, spacesApi } from '../spaces-api';
import type { SpaceCategory, SpaceChannel } from '@/types';

describe('spacesApi', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it('unwraps my spaces list from GET /spaces', async () => {
    apiRequestMock.mockResolvedValue({
      spaces: [{ id: 's1', name: 'Nebron Devs', memberCount: 4 }],
    });

    const list = await spacesApi.getMySpaces();

    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('s1');
  });

  it('joins via invite code with encoded path', async () => {
    apiRequestMock.mockResolvedValue({
      space: { id: 's2', name: 'Launch' },
      alreadyMember: false,
    });

    const res = await spacesApi.joinViaInvite('INVITE 42');
    expect(apiRequestMock).toHaveBeenCalledWith(
      'spaces',
      '/spaces/join/INVITE%2042',
      { method: 'POST' }
    );
    expect(res.alreadyMember).toBe(false);
  });

  it('sorts categories and channels deterministically', () => {
    const categories: SpaceCategory[] = [
      { id: 'c2', spaceId: 's1', name: 'Voice', position: 2, createdAt: '' },
      { id: 'c1', spaceId: 's1', name: 'Text', position: 1, createdAt: '' },
    ];
    const channels: SpaceChannel[] = [
      {
        id: 'ch2',
        spaceId: 's1',
        categoryId: 'c1',
        kind: 'text',
        name: 'random',
        topic: null,
        position: 2,
        conversationId: 'conv-2',
        permissionOverrides: [],
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'ch1',
        spaceId: 's1',
        categoryId: 'c1',
        kind: 'text',
        name: 'general',
        topic: 'Main chat',
        position: 1,
        conversationId: 'conv-1',
        permissionOverrides: [],
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'ch0',
        spaceId: 's1',
        categoryId: null,
        kind: 'announcement',
        name: 'rules',
        topic: null,
        position: 0,
        conversationId: 'conv-0',
        permissionOverrides: [],
        createdAt: '',
        updatedAt: '',
      },
    ];

    const grouped = groupChannelsByCategory(categories, channels);
    expect(grouped.uncategorized.map((c) => c.name)).toEqual(['rules']);
    expect(grouped.categorized.map((g) => g.category.name)).toEqual(['Text', 'Voice']);
    expect(grouped.categorized[0].channels.map((c) => c.name)).toEqual(['general', 'random']);
  });
});
