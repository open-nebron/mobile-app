import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequestMock = vi.fn();

vi.mock('../api-client', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

import {
  extractInviteCode,
  getSpaceInitials,
  groupChannelsByCategory,
  resolveSpaceIconUri,
  spacesApi,
} from '../spaces-api';
import {
  PermissionBits,
  canBanMembers,
  canManageChannels,
  canManageSpace,
  parsePermissions,
} from '../permissions';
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

  it('parses invite links and resolves permission bitfields accurately', () => {
    expect(extractInviteCode('https://nebron.com/spaces/join/AbCd99')).toBe('AbCd99');
    expect(extractInviteCode('  INVITE-1  ')).toBe('INVITE-1');

    const perms = parsePermissions(String(PermissionBits.MANAGE_CHANNELS | PermissionBits.BAN_MEMBERS));
    expect(canManageChannels(perms)).toBe(true);
    expect(canBanMembers(perms)).toBe(true);
    expect(canManageSpace(perms)).toBe(false);

    const adminPerms = parsePermissions(String(PermissionBits.ADMINISTRATOR));
    expect(canManageSpace(adminPerms)).toBe(true);
    expect(canManageChannels(adminPerms)).toBe(true);
  });

  it('supports template space creation, mute endpoints, and channel creation', async () => {
    apiRequestMock.mockResolvedValue({ space: { id: 's-tpl', name: 'Gaming' } });
    await spacesApi.createFromTemplate({ templateId: 'gaming', name: 'Gaming' });
    expect(apiRequestMock).toHaveBeenCalledWith(
      'spaces',
      '/spaces/from-template',
      expect.objectContaining({ method: 'POST' })
    );

    await spacesApi.muteSpace('s-tpl', '8hours');
    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces/s-tpl/mutes/space', {
      method: 'POST',
      body: JSON.stringify({ duration: '8hours' }),
    });
  });

  it('resolves Space icons from iconKey or iconUrl and formats initials', () => {
    const gatewayCfg = {
      mode: 'gateway' as const,
      gatewayUrl: 'https://demo.trycloudflare.com',
      directHost: 'localhost',
    };
    expect(getSpaceInitials('dilip josi')).toBe('DJ');
    expect(getSpaceInitials('hello')).toBe('HE');
    expect(
      resolveSpaceIconUri({ name: 'A', iconKey: 'spaces/s1/icon.png' }, gatewayCfg)
    ).toBe('https://demo.trycloudflare.com/nebron-media/spaces/s1/icon.png');
    expect(
      resolveSpaceIconUri({ name: 'A', iconKey: 'http://localhost:9000/nebron-media/x.png' }, gatewayCfg)
    ).toBe('https://demo.trycloudflare.com/nebron-media/x.png');
    expect(resolveSpaceIconUri({ name: 'A', iconKey: null, iconUrl: null }, gatewayCfg)).toBeNull();
  });

  it('calls Space Web-parity admin, roles, bans, and channel edit endpoints', async () => {
    apiRequestMock.mockResolvedValue({ space: { id: 's1', encrypted: true } });
    await spacesApi.setSpaceEncryption('s1', true);
    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces/s1/encryption', {
      method: 'POST',
      body: JSON.stringify({ enabled: true }),
    });

    apiRequestMock.mockResolvedValue({ roles: [] });
    await spacesApi.listRoles('s1');
    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces/s1/roles');

    apiRequestMock.mockResolvedValue({ bans: [] });
    await spacesApi.listBans('s1');
    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces/s1/bans');

    apiRequestMock.mockResolvedValue({ channel: { id: 'ch1', name: 'mods' } });
    await spacesApi.editChannel('s1', 'ch1', { name: 'mods', slowModeSeconds: 15 });
    expect(apiRequestMock).toHaveBeenCalledWith('spaces', '/spaces/s1/channels/ch1', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'mods', slowModeSeconds: 15 }),
    });
  });
});
