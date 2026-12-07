export const PermissionBits = {
  VIEW_CHANNELS: 1n << 0n,
  VIEW_CHANNEL: 1n << 0n,
  MANAGE_CHANNELS: 1n << 1n,
  MANAGE_ROLES: 1n << 2n,
  MANAGE_SPACE: 1n << 3n,
  KICK_MEMBERS: 1n << 4n,
  BAN_MEMBERS: 1n << 5n,
  CREATE_INVITES: 1n << 6n,
  ADMINISTRATOR: 1n << 7n,
  SEND_MESSAGES: 1n << 8n,
  MANAGE_MESSAGES: 1n << 9n,
  EMBED_LINKS: 1n << 10n,
  ATTACH_FILES: 1n << 11n,
  READ_HISTORY: 1n << 12n,
  MENTION_EVERYONE: 1n << 13n,
  ADD_REACTIONS: 1n << 14n,
  CONNECT: 1n << 15n,
  SPEAK: 1n << 16n,
  VIDEO: 1n << 17n,
  MUTE_MEMBERS: 1n << 18n,
  DEAFEN_MEMBERS: 1n << 19n,
  MANAGE_NICKNAMES: 1n << 20n,
} as const;

export function parsePermissions(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? BigInt(Math.trunc(value)) : 0n;
  }
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? BigInt(trimmed) : 0n;
}

export function hasPermission(perms: bigint, bit: bigint): boolean {
  if ((perms & PermissionBits.ADMINISTRATOR) !== 0n) return true;
  return (perms & bit) === bit;
}

export const canManageChannels = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_CHANNELS);
export const canManageRoles = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_ROLES);
export const canManageSpace = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_SPACE);
export const canCreateInvites = (p: bigint) => hasPermission(p, PermissionBits.CREATE_INVITES);
export const canManageMessages = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_MESSAGES);
export const canKickMembers = (p: bigint) => hasPermission(p, PermissionBits.KICK_MEMBERS);
export const canBanMembers = (p: bigint) => hasPermission(p, PermissionBits.BAN_MEMBERS);

export interface ChannelPermissionOverride {
  targetType: 'role' | 'member';
  targetId: string;
  allow: string;
  deny: string;
}

export interface PermissionMetaItem {
  key: keyof typeof PermissionBits;
  bit: bigint;
  label: string;
  description: string;
}

export interface PermissionGroupMeta {
  id: string;
  title: string;
  items: PermissionMetaItem[];
}

export const PERMISSION_GROUPS: PermissionGroupMeta[] = [
  {
    id: 'general',
    title: 'General Space Permissions',
    items: [
      {
        key: 'VIEW_CHANNEL',
        bit: PermissionBits.VIEW_CHANNEL,
        label: 'View Channels',
        description: 'View channels by default (excluding private channels).',
      },
      {
        key: 'MANAGE_CHANNELS',
        bit: PermissionBits.MANAGE_CHANNELS,
        label: 'Manage Channels',
        description: 'Create, edit, and delete channels and categories.',
      },
      {
        key: 'MANAGE_ROLES',
        bit: PermissionBits.MANAGE_ROLES,
        label: 'Manage Roles',
        description: 'Create and edit roles below your highest role.',
      },
      {
        key: 'MANAGE_SPACE',
        bit: PermissionBits.MANAGE_SPACE,
        label: 'Manage Space',
        description: 'Change Space name, icon, banner, AFK, and welcome screen.',
      },
      {
        key: 'ADMINISTRATOR',
        bit: PermissionBits.ADMINISTRATOR,
        label: 'Administrator',
        description: 'Grants every permission and bypasses channel overrides.',
      },
    ],
  },
  {
    id: 'membership',
    title: 'Membership & Moderation',
    items: [
      {
        key: 'CREATE_INVITES',
        bit: PermissionBits.CREATE_INVITES,
        label: 'Create Invites',
        description: 'Invite new members to join this Space.',
      },
      {
        key: 'KICK_MEMBERS',
        bit: PermissionBits.KICK_MEMBERS,
        label: 'Kick Members',
        description: 'Remove lower-ranked members from the Space.',
      },
      {
        key: 'BAN_MEMBERS',
        bit: PermissionBits.BAN_MEMBERS,
        label: 'Ban Members',
        description: 'Permanently ban members and manage the ban list.',
      },
      {
        key: 'MANAGE_NICKNAMES',
        bit: PermissionBits.MANAGE_NICKNAMES,
        label: 'Manage Nicknames',
        description: 'Change server nicknames of other members.',
      },
    ],
  },
  {
    id: 'text',
    title: 'Text Channel Permissions',
    items: [
      {
        key: 'SEND_MESSAGES',
        bit: PermissionBits.SEND_MESSAGES,
        label: 'Send Messages',
        description: 'Send messages in text channels.',
      },
      {
        key: 'READ_HISTORY',
        bit: PermissionBits.READ_HISTORY,
        label: 'Read Message History',
        description: 'Read prior messages sent in text channels.',
      },
      {
        key: 'MANAGE_MESSAGES',
        bit: PermissionBits.MANAGE_MESSAGES,
        label: 'Manage Messages',
        description: 'Pin or delete messages sent by other members.',
      },
      {
        key: 'EMBED_LINKS',
        bit: PermissionBits.EMBED_LINKS,
        label: 'Embed Links',
        description: 'Show rich previews for posted links.',
      },
      {
        key: 'ATTACH_FILES',
        bit: PermissionBits.ATTACH_FILES,
        label: 'Attach Files',
        description: 'Upload images, videos, and files in channels.',
      },
      {
        key: 'ADD_REACTIONS',
        bit: PermissionBits.ADD_REACTIONS,
        label: 'Add Reactions',
        description: 'React with emoji on channel messages.',
      },
      {
        key: 'MENTION_EVERYONE',
        bit: PermissionBits.MENTION_EVERYONE,
        label: 'Mention Everyone',
        description: 'Use @everyone or @here notifications.',
      },
    ],
  },
  {
    id: 'voice',
    title: 'Voice & Stage Permissions',
    items: [
      {
        key: 'CONNECT',
        bit: PermissionBits.CONNECT,
        label: 'Connect',
        description: 'Join voice channels in this Space.',
      },
      {
        key: 'SPEAK',
        bit: PermissionBits.SPEAK,
        label: 'Speak',
        description: 'Talk with microphone enabled in voice channels.',
      },
      {
        key: 'VIDEO',
        bit: PermissionBits.VIDEO,
        label: 'Video & Screen Share',
        description: 'Stream camera video in voice channels.',
      },
      {
        key: 'MUTE_MEMBERS',
        bit: PermissionBits.MUTE_MEMBERS,
        label: 'Mute Members',
        description: 'Server-mute other participants in voice channels.',
      },
      {
        key: 'DEAFEN_MEMBERS',
        bit: PermissionBits.DEAFEN_MEMBERS,
        label: 'Deafen Members',
        description: 'Server-deafen other participants in voice channels.',
      },
    ],
  },
];

export function hasBit(perms: string | bigint | undefined | null, bit: bigint): boolean {
  if (perms === undefined || perms === null) return false;
  try {
    return hasPermission(parsePermissions(perms), bit);
  } catch {
    return false;
  }
}

export function togglePermissionBit(perms: string | bigint, bit: bigint): string {
  const current = parsePermissions(perms);
  const next = (current & bit) === bit ? current & ~bit : current | bit;
  return next.toString();
}

export function getOverrideState(
  override: ChannelPermissionOverride | undefined,
  bit: bigint
): 'allow' | 'deny' | 'inherit' {
  if (!override) return 'inherit';
  if (hasBit(override.allow, bit)) return 'allow';
  if (hasBit(override.deny, bit)) return 'deny';
  return 'inherit';
}

export function setOverrideBit(
  override: ChannelPermissionOverride,
  bit: bigint,
  state: 'allow' | 'deny' | 'inherit'
): ChannelPermissionOverride {
  let allow = parsePermissions(override.allow);
  let deny = parsePermissions(override.deny);

  allow &= ~bit;
  deny &= ~bit;
  if (state === 'allow') {
    allow |= bit;
  } else if (state === 'deny') {
    deny |= bit;
  }

  return {
    ...override,
    allow: allow.toString(),
    deny: deny.toString(),
  };
}
